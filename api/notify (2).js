/* Sends a schedule-change push to the students of one قسم + فرقة.
   Vercel serverless function. Env: SUPABASE_URL, SUPABASE_ANON_KEY, PUSH_SECRET,
   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT.
   The database side is two SECURITY DEFINER functions that only answer to PUSH_SECRET,
   so this function never holds a service-role key. */
const webpush = require("web-push");

const SUPABASE_URL = process.env.SUPABASE_URL || "";
const ANON_KEY = process.env.SUPABASE_ANON_KEY || "";
const PUSH_SECRET = process.env.PUSH_SECRET || "";

if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
  webpush.setVapidDetails(
    process.env.VAPID_SUBJECT || "mailto:omar-tech1@users.noreply.github.com",
    process.env.VAPID_PUBLIC_KEY,
    process.env.VAPID_PRIVATE_KEY,
  );
}

async function rpc(name, body) {
  return fetch(`${SUPABASE_URL}/rest/v1/rpc/${name}`, {
    method: "POST",
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
}

module.exports = async (req, res) => {
  res.setHeader("Access-Control-Allow-Origin", "*");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
  if (req.method === "OPTIONS") return res.status(204).end();
  if (req.method !== "POST") return res.status(405).json({ error: "method" });
  if (!SUPABASE_URL || !ANON_KEY || !PUSH_SECRET || !process.env.VAPID_PRIVATE_KEY) {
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

  const userRes = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
    headers: { apikey: ANON_KEY, Authorization: `Bearer ${token}` },
  });
  if (!userRes.ok) return res.status(401).json({ error: "bad-token" });
  const user = await userRes.json();
  const meta = (user && user.app_metadata) || {};
  if (!(meta.role === "admin" || Boolean(meta.department))) return res.status(403).json({ error: "forbidden" });

  const targetsRes = await rpc("push_targets", { p_department: department, p_year: studyYear, p_secret: PUSH_SECRET });
  if (!targetsRes.ok) return res.status(502).json({ error: "lookup" });
  const rows = await targetsRes.json();

  const payload = JSON.stringify({
    title: "جدولك اتغير",
    body: `في تعديل على جدول ${department} — الفرقة ${studyYear}. افتح التطبيق تشوف الجديد.`,
    url: "./",
  });

  let sent = 0;
  const dead = [];
  await Promise.all((rows || []).map(async (row) => {
    try {
      await webpush.sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, { TTL: 3600 });
      sent += 1;
    } catch (error) {
      const status = error && error.statusCode;
      if (status === 404 || status === 410) dead.push(row.id);
    }
  }));

  if (dead.length) {
    await rpc("push_prune", { p_ids: dead, p_secret: PUSH_SECRET }).catch(() => {});
  }
  return res.status(200).json({ subscriptions: (rows || []).length, sent, pruned: dead.length });
};
