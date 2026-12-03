import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { isSupabaseConfigured, supabase } from "../lib/supabase";
import { GENERIC_ERROR, NETWORK_ERROR, NOT_CONFIGURED_ERROR, translateAuthError } from "../lib/authErrors";
import { tr } from "../i18n";

export type Role = "user" | "admin";
export type Status = "active" | "inactive";

/** صف من جدول profiles. الدور والحالة تنقرأ من قاعدة البيانات فقط. */
export interface Profile {
  id: string;
  name: string;
  email: string;
  age: number | null;
  role: Role;
  status: Status;
}

export type AuthResult<T = object> = ({ ok: true } & T) | { ok: false; error: string };

interface RegisterInput {
  name: string;
  email: string;
  password: string;
  age: number | null;
}

interface AuthContextValue {
  /** ملف المستخدم الحالي من قاعدة البيانات (null لو غير مسجّل أو الحساب موقوف). */
  user: Profile | null;
  isAuthenticated: boolean;
  isAdmin: boolean;
  /** true أثناء استرجاع الجلسة وقراءة الـ profile. */
  loading: boolean;
  /** فيه جلسة Supabase (مثلًا من رابط إعادة تعيين كلمة المرور). */
  hasSession: boolean;
  login: (email: string, password: string) => Promise<AuthResult<{ role: Role }>>;
  register: (input: RegisterInput) => Promise<AuthResult<{ needsEmailConfirmation: boolean; role?: Role }>>;
  logout: () => Promise<void>;
  requestPasswordReset: (email: string) => Promise<AuthResult>;
  updatePassword: (password: string) => Promise<AuthResult>;
}

interface ProfileDbRow {
  id: string;
  name: string;
  email: string;
  age: number | null;
  role: string;
  status: string;
}

type SyncResult = { profile: Profile } | { profile: null; error?: string };

const AuthContext = createContext<AuthContextValue | null>(null);

const INACTIVE_ERROR = "تم إيقاف هذا الحساب. تواصل مع مسؤول النظام";
const MISSING_PROFILE_ERROR = "حسابك غير مكتمل. تواصل مع مسؤول النظام";
const PROFILE_LOAD_ERROR = "تعذّر تحميل بيانات حسابك. حاول مرة أخرى";

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [loading, setLoading] = useState(true);

  const profileRef = useRef<Profile | null>(null);
  const seqRef = useRef(0);
  const inflightRef = useRef<{ userId: string; promise: Promise<SyncResult> } | null>(null);

  const applyProfile = useCallback((p: Profile | null) => {
    profileRef.current = p;
    setProfile(p);
  }, []);

  /**
   * المصدر الوحيد لحالة المستخدم: يأخذ الجلسة، يقرأ الـ profile من DB، ويتأكد أن الحساب active.
   * الدور لا يأتي من الإيميل ولا من localStorage أبدًا.
   */
  const syncSession = useCallback(
    (s: Session | null): Promise<SyncResult> => {
      if (!s) {
        seqRef.current++;
        inflightRef.current = null;
        setSession(null);
        applyProfile(null);
        setLoading(false);
        return Promise.resolve({ profile: null });
      }

      // نفس المستخدم محمّل أصلًا (تجديد توكن / رجوع للتبويب): لا نعيد التحميل ولا نعرض شاشة تحميل
      if (profileRef.current?.id === s.user.id) {
        setSession(s);
        return Promise.resolve({ profile: profileRef.current });
      }

      // نفس الطلب شغّال حاليًا: نشاركه بدل طلب مكرر
      if (inflightRef.current?.userId === s.user.id) {
        return inflightRef.current.promise;
      }

      const seq = ++seqRef.current;
      setLoading(true);

      const promise = (async (): Promise<SyncResult> => {
        const { data: rawRow, error } = await supabase
          .from("profiles")
          .select("id, name, email, age, role, status")
          .eq("id", s.user.id)
          .maybeSingle();
        const data = rawRow as unknown as ProfileDbRow | null;

        const isLatest = seq === seqRef.current;

        if (error) {
          // خطأ شبكة/خادم: ما نسجّل خروج نهائي، نكتفي بعدم اعتباره مسجّل دخول الآن
          if (isLatest) {
            setSession(null);
            applyProfile(null);
            setLoading(false);
          }
          return { profile: null, error: tr(PROFILE_LOAD_ERROR) };
        }

        if (!data || data.status !== "active") {
          // لا يوجد profile، أو الحساب موقوف (inactive): نمنع الدخول ونلغي الجلسة
          if (isLatest) {
            setSession(null);
            applyProfile(null);
            setLoading(false);
          }
          await supabase.auth.signOut({ scope: "local" });
          return { profile: null, error: tr(data ? INACTIVE_ERROR : MISSING_PROFILE_ERROR) };
        }

        const p: Profile = {
          id: data.id,
          name: data.name,
          email: data.email,
          age: data.age ?? null,
          role: data.role === "admin" ? "admin" : "user",
          status: "active",
        };

        if (isLatest) {
          setSession(s);
          applyProfile(p);
          setLoading(false);
        }
        return { profile: p };
      })();

      inflightRef.current = { userId: s.user.id, promise };
      void promise.finally(() => {
        if (inflightRef.current?.promise === promise) inflightRef.current = null;
      });
      return promise;
    },
    [applyProfile],
  );

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setLoading(false);
      return;
    }

    let mounted = true;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, s) => {
      // مهم: لا ننفّذ طلبات Supabase داخل هذا الـ callback مباشرة (قد يسبب تعليق)، فنؤجلها.
      setTimeout(() => {
        if (!mounted) return;
        if (event === "SIGNED_OUT") {
          void syncSession(null);
        } else if (event === "TOKEN_REFRESHED" || event === "USER_UPDATED") {
          if (s) setSession(s);
        } else {
          // INITIAL_SESSION / SIGNED_IN / PASSWORD_RECOVERY
          void syncSession(s);
        }
      }, 0);
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [syncSession]);

  const login = useCallback<AuthContextValue["login"]>(
    async (email, password) => {
      if (!isSupabaseConfigured) return { ok: false, error: tr(NOT_CONFIGURED_ERROR) };
      try {
        const { data, error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });
        if (error) return { ok: false, error: translateAuthError(error) };
        if (!data.session) return { ok: false, error: tr(GENERIC_ERROR) };

        const result = await syncSession(data.session);
        if (!result.profile) return { ok: false, error: result.error ?? tr(GENERIC_ERROR) };
        return { ok: true, role: result.profile.role };
      } catch {
        return { ok: false, error: tr(NETWORK_ERROR) };
      }
    },
    [syncSession],
  );

  const register = useCallback<AuthContextValue["register"]>(
    async ({ name, email, password, age }) => {
      if (!isSupabaseConfigured) return { ok: false, error: tr(NOT_CONFIGURED_ERROR) };
      try {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            // يقرأها التريقر handle_new_user لإنشاء الـ profile. الدور دايمًا 'user' من الـ DB.
            data: { name: name.trim(), age },
            emailRedirectTo: `${window.location.origin}/login`,
          },
        });
        if (error) return { ok: false, error: translateAuthError(error) };

        // Supabase يرجع مستخدم وهمي بدون identities لو الإيميل مسجّل مسبقًا (عند تفعيل تأكيد الإيميل)
        if (data.user && data.user.identities && data.user.identities.length === 0) {
          return { ok: false, error: translateAuthError({ code: "user_already_exists" }) };
        }

        if (!data.session) {
          // تأكيد الإيميل مفعّل: لازم يفتح رابط التأكيد أول
          return { ok: true, needsEmailConfirmation: true };
        }

        const result = await syncSession(data.session);
        if (!result.profile) return { ok: false, error: result.error ?? tr(GENERIC_ERROR) };
        return { ok: true, needsEmailConfirmation: false, role: result.profile.role };
      } catch {
        return { ok: false, error: tr(NETWORK_ERROR) };
      }
    },
    [syncSession],
  );

  const logout = useCallback(async () => {
    // نمسح الحالة فورًا ثم نلغي الجلسة (على هذا الجهاز فقط)
    void syncSession(null);
    try {
      await supabase.auth.signOut({ scope: "local" });
    } catch {
      /* الجلسة انمسحت محليًا في كل الأحوال */
    }
  }, [syncSession]);

  const requestPasswordReset = useCallback<AuthContextValue["requestPasswordReset"]>(async (email) => {
    if (!isSupabaseConfigured) return { ok: false, error: tr(NOT_CONFIGURED_ERROR) };
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) return { ok: false, error: translateAuthError(error) };
      return { ok: true };
    } catch {
      return { ok: false, error: tr(NETWORK_ERROR) };
    }
  }, []);

  const updatePassword = useCallback<AuthContextValue["updatePassword"]>(async (password) => {
    if (!isSupabaseConfigured) return { ok: false, error: tr(NOT_CONFIGURED_ERROR) };
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) return { ok: false, error: translateAuthError(error) };
      return { ok: true };
    } catch {
      return { ok: false, error: tr(NETWORK_ERROR) };
    }
  }, []);

  const value = useMemo<AuthContextValue>(
    () => ({
      user: profile,
      isAuthenticated: !!profile,
      isAdmin: profile?.role === "admin",
      loading,
      hasSession: !!session,
      login,
      register,
      logout,
      requestPasswordReset,
      updatePassword,
    }),
    [profile, session, loading, login, register, logout, requestPasswordReset, updatePassword],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used within AuthProvider");
  return ctx;
}
