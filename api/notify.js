/* Sends a schedule-change push to the students of one قسم + فرقة.
   Vercel serverless function. Env: SUPABASE_URL, SUPABASE_SERVICE_KEY, SUPABASE_ANON_KEY,
   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT. */
const webpush = require("web-push");

const SUPABASE_URL = process.env.SUPABASE_URL || "";
const SERVICE_KEY = process.env.SUPABASE_SERVICE_KEY || "";
const ANON_KEY = process.env.SUPABASE_ANON_KEY || "";

if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:omar-tech1@users.noreply.github.com",
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
}

function svc(path, options = {}) {
  return fetch(`${SUPABASE_URL}${path}`, {
    ...options,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: `Bearer ${SERVICE_KEY}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!SUPABASE_URL || !SERVICE_KEY || !process.env.VAPID_PRIVATE_KEY) {
    return res.status(503).json({ error: "not-configured" });
  }

  const auth = req.headers.authorization || "";
  const token = auth.startsWith("Bearer ") ? auth.slice(7) : "";
  if (!token) return res.status(401).json({ error: "no-token" });

  let body = req.body;
  if (typeof body === "string") { try { body = JSON.parse(body); } catch (e) { body = {}; } }
  const department = body && body.department;
  const studyYear = body && body.study_year;
  if (!department || !studyYear) return res.status(400).json({ error: "scope" });

  // only a signed-in admin or a department head may trigger a send
  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return res.status(401).json({ error: "bad-token" });
  const user = await userRes.json();
  const meta = (user && user.app_metadata) || {};
  const allowed = meta.role === "admin" || Boolean(meta.department);
  if (!allowed) return res.status(403).json({ error: "forbidden" });

  const q = `/rest/v1/push_subscriptions?select=id,endpoint,p256dh,auth&department=eq.${encodeURIComponent(department)}&study_year=eq.${encodeURIComponent(studyYear)}`;
  const rowsRes = await svc(q);
  if (!rowsRes.ok) return res.status(502).json({ error: "lookup" });
  const rows = await rowsRes.json();

  const payload = JSON.stringify({
    title: "جدولك اتغير",
    body: `في تعديل على جدول ${department} — الفرقة ${studyYear}. افتح التطبيق تشوف الجديد.`,
    url: "./",
  });

  let sent = 0;
  const dead = [];
  await Promise.all(rows.map(async (row) => {
    try {
      await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, { TTL: 3600 });
      sent += 1;
    } catch (error) {
      const status = error && error.statusCode;
      if (status === 404 || status === 410) dead.push(row.id);
    }
  }));

  if (dead.length) {
    await svc(`/rest/v1/push_subscriptions?id=in.(${dead.join(",")})`, { method: "DELETE" }).catch(() => {});
  }
  return res.status(200).json({ subscriptions: rows.length, sent, pruned: dead.length });
};
