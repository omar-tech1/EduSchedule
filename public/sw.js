/* EduSchedule push worker: shows a schedule-change notification, and opens the app on tap.
   It never caches anything, so it cannot serve a stale build. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("push", (event) => {
  let data = {};
  try { data = event.data ? event.data.json() : {}; } catch (e) { data = {}; }
  const title = data.title || "جدولك اتغير";
  const options = {
    body: data.body || "في تعديل جديد على جدول فرقتك.",
    icon: "icon-192.png",
    badge: "icon-192.png",
    dir: "rtl",
    lang: "ar",
    tag: "schedule-change",
    renotify: true,
    data: { url: data.url || "./" },
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

/* The browser can rotate or drop a subscription on its own. Subscribe again with the same
   key so notifications keep arriving; the next visit to the app writes the new endpoint to
   the database, which is what the sender reads. */
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil((async () => {
    try {
      const old = event.oldSubscription;
      const key = old && old.options && old.options.applicationServerKey;
      if (!key) return;
      await self.registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: key });
    } catch (e) { /* the next visit to the app repairs it instead */ }
  })());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const target = (event.notification.data && event.notification.data.url) || "./";
  event.waitUntil(self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((list) => {
    for (const client of list) {
      if (client.url.indexOf(self.registration.scope) === 0 && "focus" in client) return client.focus();
    }
    return self.clients.openWindow(target);
  }));
});
