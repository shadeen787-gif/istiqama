import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;

/** false لو ملف .env ناقص — الواجهة تعرض رسالة واضحة بدل ما تنهار. */
export const isSupabaseConfigured = Boolean(url && anonKey);

if (!isSupabaseConfigured) {
  console.error("Supabase: عيّن VITE_SUPABASE_URL و VITE_SUPABASE_ANON_KEY في ملف .env");
}

export const supabase = createClient(url || "http://localhost:54321", anonKey || "missing-anon-key", {
  auth: {
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: true, // لازم لروابط إعادة تعيين كلمة المرور وتأكيد الإيميل
  },
});
