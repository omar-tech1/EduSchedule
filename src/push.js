/* Schedule-change notifications. Everything here is opt-in and optional: if any part of it
   is missing (no VAPID key, no service worker support, a refused permission) the schedule
   screens carry on exactly as before. */
const VAPID_PUBLIC_KEY = process.env.REACT_APP_VAPID_PUBLIC_KEY || "";

export function pushSupported() {
  /* Without a VAPID key there is nothing to subscribe to, so the opt-in stays hidden
     rather than showing a button that cannot work. */
  return Boolean(VAPID_PUBLIC_KEY)
    && typeof window !== "undefined"
    && "serviceWorker" in navigator
    && "PushManager" in window
    && "Notification" in window;
}

function urlBase64ToUint8Array(base64String) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i += 1) out[i] = raw.charCodeAt(i);
  return out;
}

export async function subscribeStudent(supabase, department, studyYear) {
  if (!pushSupported()) return { ok: false, reason: "unsupported" };
  if (!VAPID_PUBLIC_KEY) return { ok: false, reason: "unconfigured" };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, reason: permission };
  const registration = await navigator.serviceWorker.register(`${process.env.PUBLIC_URL}/sw.js`);
  await navigator.serviceWorker.ready;
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }
  const json = subscription.toJSON();
  /* A plain insert: the table allows inserts and nothing else, so an upsert would be
     refused by the row-level security policy. Re-subscribing the same device simply
     hits the unique endpoint and counts as success. */
  const { error } = await supabase.from("push_subscriptions").insert({
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    department,
    study_year: studyYear,
  });
  if (error && error.code !== "23505") return { ok: false, reason: "store" };
  return { ok: true };
}

/* Fire and forget: the admin's save has already succeeded by the time this runs, and a
   failure here must never be visible to them or change what happened to the lecture. */
export function notifyScheduleChange(supabase, department, studyYear) {
  try {
    supabase.auth.getSession().then(({ data }) => {
      const token = data && data.session && data.session.access_token;
      if (!token || !department || !studyYear) return;
      fetch(`${process.env.PUBLIC_URL}/api/notify`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
        body: JSON.stringify({ department, study_year: studyYear }),
      }).catch(() => {});
    }).catch(() => {});
  } catch (e) { /* never let a notification break a save */ }
}
