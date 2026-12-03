import { Fragment, createContext, createElement, useContext, useEffect, useState, type ReactNode } from "react";
import i18next from "i18next";
import { I18nextProvider, initReactI18next } from "react-i18next";
import { en } from "./en";

/**
 * نظام اللغة (عربي / إنجليزي) مبني على المكتبة القياسية i18next (+ react-i18next).
 *
 * الفكرة: النص العربي نفسه هو «المفتاح». نكتب في الكود tr("نص عربي"):
 *  - لو اللغة عربي يرجع النص كما هو (ما له ترجمة عربية، فالمكتبة ترجّع المفتاح نفسه).
 *  - لو اللغة إنجليزي تدوّر المكتبة عليه في القاموس (en.ts) وترجع ترجمته.
 *  - لو ما لقت ترجمة ترجع العربي (ما ينكسر شي).
 * للجمل اللي فيها قيم متغيرة: tr("مرحبًا {name}", { name }) — نستبدل {name} بأنفسنا.
 *
 * تغيير اللغة يعيد بناء الصفحات (key في LanguageProvider) فتتحدث كل النصوص مرة وحدة.
 */

export type Lang = "ar" | "en";

const STORAGE_KEY = "istiqamah-lang";

function readStored(): Lang {
  try {
    const v = localStorage.getItem(STORAGE_KEY);
    if (v === "ar" || v === "en") return v;
  } catch {
    /* ignore storage errors */
  }
  return "ar";
}

let current: Lang = typeof window === "undefined" ? "ar" : readStored();

export function getLang(): Lang {
  return current;
}

/** اللغة المخزّنة لهذا المتصفح — تُستخدم أيضًا من الإشعارات. */
export function setLangValue(lang: Lang): void {
  current = lang;
  try {
    localStorage.setItem(STORAGE_KEY, lang);
  } catch {
    /* ignore storage errors */
  }
}

/** نسخة i18next الخاصة بالتطبيق. المفاتيح نصوص عربية، فنلغي الفواصل (. و :) اللي تستخدمها المكتبة. */
export const i18n = i18next.createInstance();
void i18n.use(initReactI18next).init({
  lng: current,
  fallbackLng: false,
  resources: { en: { translation: en }, ar: { translation: {} } },
  keySeparator: false,
  nsSeparator: false,
  returnEmptyString: false,
  // القيم المتغيرة {name} نبدلها بأنفسنا بعد الترجمة، فنعطّل استبدال المكتبة (فاصل غير مستخدم)
  interpolation: { prefix: "\u0001{{", suffix: "}}\u0001", escapeValue: false },
  initAsync: false, // الترجمات داخل الكود، فنبدأ بشكل متزامن بدون انتظار
});

export function tr(text: string, vars?: Record<string, string | number>): string {
  let out = i18n.t(text, { lng: current, defaultValue: text }) as string;
  if (vars) {
    for (const k of Object.keys(vars)) out = out.split(`{${k}}`).join(String(vars[k]));
  }
  return out;
}

/**
 * يلف كائن ثوابت فيه نصوص عربية (جداول أسماء/رسائل) بحيث كل نص يُترجم لحظة القراءة،
 * فتتغير الترجمة مع اللغة حتى لو الكائن معرّف مرة وحدة في أعلى الملف.
 */
export function lazyTr<T extends object>(obj: T): T {
  return new Proxy(obj, {
    get(target, key, receiver) {
      const v = Reflect.get(target, key, receiver);
      if (typeof v === "string") return tr(v);
      if (v !== null && typeof v === "object") return lazyTr(v as object);
      return v;
    },
  });
}

/** أرقام: عربي-هندية في العربية، لاتينية في الإنجليزية. */
export function num(n: number | string): string {
  const s = String(n);
  if (current === "en") return s;
  return s.replace(/\d/g, (d) => "٠١٢٣٤٥٦٧٨٩"[Number(d)]);
}

/** اسم محلي للغة للاستخدام في locale (التواريخ). */
export function locale(): string {
  return current === "en" ? "en-US" : "ar-SA";
}

interface LanguageValue {
  lang: Lang;
  setLang: (l: Lang) => void;
}

const LanguageContext = createContext<LanguageValue | null>(null);

function applyToDocument(lang: Lang) {
  const root = document.documentElement;
  root.lang = lang;
  root.dir = lang === "ar" ? "rtl" : "ltr";
  document.title = lang === "ar" ? "استقامة · Istiqamah" : "Istiqamah · استقامة";
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current);

  useEffect(() => {
    applyToDocument(lang);
  }, [lang]);

  function setLang(next: Lang) {
    setLangValue(next); // قبل الـ render عشان tr() تقرأ اللغة الجديدة
    void i18n.changeLanguage(next);
    setLangState(next);
  }

  return createElement(
    I18nextProvider,
    { i18n },
    createElement(LanguageContext.Provider, { value: { lang, setLang } }, children),
  );
}

/**
 * يعيد بناء كل ما تحته لما تتغير اللغة (key) فتتحدث كل النصوص مرة وحدة.
 * نحطه تحت AuthProvider عشان تسجيل الدخول ما يتأثر بتغيير اللغة.
 */
export function LanguageBoundary({ children }: { children: ReactNode }) {
  const { lang } = useLanguage();
  return createElement(Fragment, { key: lang }, children);
}

export function useLanguage(): LanguageValue {
  const ctx = useContext(LanguageContext);
  if (!ctx) throw new Error("useLanguage must be used within LanguageProvider");
  return ctx;
}
