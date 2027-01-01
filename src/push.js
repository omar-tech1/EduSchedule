/* Schedule-change notifications. Everything here is opt-in and optional: if any part of it
   is missing (no VAPID key, no service worker support, a refused permission) the schedule
   screens carry on exactly as before. */
const VAPID_PUBLIC_KEY = process.env.REACT_APP_VAPID_PUBLIC_KEY || "";
/* Remembers that this device asked for notifications, so a later visit can quietly repair
   the subscription without showing a button the student already pressed. */
const OPTED_IN_KEY = "eduschedule-push-opted-in";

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

function rememberOptIn(on) {
  try {
    if (on) localStorage.setItem(OPTED_IN_KEY, "on");
    else localStorage.removeItem(OPTED_IN_KEY);
  } catch (e) { /* private mode: the button still works for this visit */ }
}

function rememberedOptIn() {
  try { return localStorage.getItem(OPTED_IN_KEY) === "on"; } catch (e) { return false; }
}

async function workerRegistration() {
  const registration = await navigator.serviceWorker.register(`${process.env.PUBLIC_URL}/sw.js`);
  await navigator.serviceWorker.ready;
  return registration;
}

/* A plain insert: the table allows inserts and nothing else, so an upsert would be
   refused by the row-level security policy. Re-subscribing the same device simply hits
   the unique endpoint and counts as success. */
async function storeSubscription(supabase, subscription, department, studyYear) {
  const json = subscription.toJSON();
  const { error } = await supabase.from("push_subscriptions").insert({
    endpoint: json.endpoint,
    p256dh: json.keys.p256dh,
    auth: json.keys.auth,
    department,
    study_year: studyYear,
  });
  if (error && error.code !== "23505") return false;
  return true;
}

export async function subscribeStudent(supabase, department, studyYear) {
  if (!pushSupported()) return { ok: false, reason: "unsupported" };
  if (!VAPID_PUBLIC_KEY) return { ok: false, reason: "unconfigured" };
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return { ok: false, reason: permission };
  const registration = await workerRegistration();
  let subscription = await registration.pushManager.getSubscription();
  if (!subscription) {
    subscription = await registration.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
    });
  }
  const stored = await storeSubscription(supabase, subscription, department, studyYear);
  if (!stored) return { ok: false, reason: "store" };
  rememberOptIn(true);
  return { ok: true };
}

/* Runs on every visit to a schedule this device already opted into. The browser can drop
   a push subscription by itself, and a send that found the old endpoint dead prunes its
   row; either way the student would silently stop getting notifications. Put the
   subscription and the row back without asking for permission again. */
export async function syncStudentSubscription(supabase, department, studyYear) {
  if (!pushSupported() || !VAPID_PUBLIC_KEY) return { ok: false, reason: "unsupported" };
  if (!rememberedOptIn()) return { ok: false, reason: "not-opted-in" };
  if (typeof Notification === "undefined") return { ok: false, reason: "unsupported" };
  if (Notification.permission === "denied") {
    rememberOptIn(false);
    return { ok: false, reason: "denied" };
  }
  if (Notification.permission !== "granted") return { ok: false, reason: "default" };
  try {
    const registration = await workerRegistration();
    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY),
      });
    }
    const stored = await storeSubscription(supabase, subscription, department, studyYear);
    if (!stored) return { ok: false, reason: "store" };
    return { ok: true };
  } catch (e) {
    return { ok: false, reason: "error" };
  }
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
