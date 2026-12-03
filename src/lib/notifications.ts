import { notificationContent, type PostureProblem } from "./postureProblems";
import { getLang, tr } from "../i18n";

/**
 * إشعارات سطح المكتب (Browser Notification API).
 *
 * حدود صريحة:
 *  - تعمل ما دام موقع استقامة مفتوحًا في تبويب (حتى لو أنت على موقع/برنامج آخر).
 *  - لا تعمل بعد إغلاق التبويب كليًا — وهذا مقصود: كشف الوضعية يتم بالكاميرا داخل الصفحة،
 *    فلو أُغلقت الصفحة ما فيه شي يكتشف أصلًا، ولهذا ما أضفنا Web Push ولا خادم إشعارات.
 *  - التفعيل محفوظ لكل حساب على هذا المتصفح (localStorage)، والإذن نفسه يخص المتصفح.
 */

const KEY_PREFIX = "istiqamah-notify:";
const keyFor = (userId: string | null) => `${KEY_PREFIX}${userId ?? "guest"}`;

export type NotificationPermissionState = NotificationPermission | "unsupported";

export function getNotificationPermission(): NotificationPermissionState {
  if (typeof window === "undefined" || !("Notification" in window)) return "unsupported";
  return Notification.permission;
}

/** تفضيل المستخدم المحفوظ (لا يعني أن الإذن ممنوح). */
export function readNotifyPreference(userId: string | null): boolean {
  try {
    return localStorage.getItem(keyFor(userId)) === "1";
  } catch {
    return false;
  }
}

export function writeNotifyPreference(userId: string | null, on: boolean): void {
  try {
    localStorage.setItem(keyFor(userId), on ? "1" : "0");
  } catch {
    /* ignore storage errors */
  }
}

/** فعّلها المستخدم وفعلًا الإذن ممنوح. */
export function notificationsActive(userId: string | null): boolean {
  return readNotifyPreference(userId) && getNotificationPermission() === "granted";
}

export type EnableResult = "enabled" | "denied" | "dismissed" | "unsupported";

/** يطلب إذن المتصفح — يُستدعى فقط لما المستخدم يشغّل الخيار بنفسه. */
export async function enableNotifications(userId: string | null): Promise<EnableResult> {
  const perm = getNotificationPermission();
  if (perm === "unsupported") return "unsupported";
  let result: NotificationPermission = perm;
  if (perm === "default") {
    try {
      result = await Notification.requestPermission();
    } catch {
      return "dismissed";
    }
  }
  if (result === "granted") {
    writeNotifyPreference(userId, true);
    void registerWorker();
    return "enabled";
  }
  writeNotifyPreference(userId, false);
  return result === "denied" ? "denied" : "dismissed";
}

export function disableNotifications(userId: string | null): void {
  writeNotifyPreference(userId, false);
}

async function registerWorker(): Promise<ServiceWorkerRegistration | null> {
  try {
    if (!("serviceWorker" in navigator)) return null;
    await navigator.serviceWorker.register("/sw.js");
    // showNotification يحتاج عاملًا نشطًا؛ ننتظره بحد أقصى 3 ثوانٍ
    return await Promise.race([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 3000)),
    ]);
  } catch {
    return null;
  }
}

async function show(title: string, options: NotificationOptions): Promise<boolean> {
  try {
    const reg = await registerWorker();
    if (reg) {
      await reg.showNotification(title, options);
      return true;
    }
    new Notification(title, options);
    return true;
  } catch {
    try {
      new Notification(title, options);
      return true;
    } catch (e) {
      console.warn("[notifications] تعذّر إرسال الإشعار", e);
      return false;
    }
  }
}

/** يرسل إشعار مشكلة الوضعية. يرجع true لو أُرسل فعلًا. */
export async function sendPostureNotification(userId: string | null, problem: PostureProblem): Promise<boolean> {
  if (!notificationsActive(userId)) return false;
  const { title, body } = notificationContent(problem);
  return show(title, {
    body,
    lang: getLang(),
    dir: getLang() === "ar" ? "rtl" : "ltr",
    icon: "/notification-icon.png",
    tag: `posture-${problem}`, // نفس المشكلة تستبدل إشعارها السابق بدل التراكم
    renotify: true, // ومع الاستبدال يُنبَّه المستخدم من جديد (بدون هذا يستبدله المتصفح بصمت)
  } as NotificationOptions);
}

/** إشعار تجريبي عند تفعيل الخيار، ليتأكد المستخدم أنها تظهر. */
export async function sendTestNotification(userId: string | null): Promise<boolean> {
  if (!notificationsActive(userId)) return false;
  return show(tr("استقامة"), {
    body: tr("تم تفعيل الإشعارات. سننبّهك لو لاحظنا انحراف وضعيتك أثناء المراقبة."),
    lang: getLang(),
    dir: getLang() === "ar" ? "rtl" : "ltr",
    icon: "/notification-icon.png",
    tag: "posture-test",
    renotify: true,
  } as NotificationOptions);
}
