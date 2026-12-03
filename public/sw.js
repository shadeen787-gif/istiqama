/* Service Worker بسيط: وظيفته الوحيدة عرض الإشعارات وفتح التطبيق عند الضغط عليها.
   لا يخزّن ملفات ولا يستقبل Push من خادم — الكشف نفسه يعمل داخل الصفحة المفتوحة. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
      for (const c of list) {
        if ("focus" in c) return c.focus();
      }
      return self.clients.openWindow("/monitoring");
    })
  );
});
