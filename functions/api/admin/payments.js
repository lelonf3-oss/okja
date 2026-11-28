// GET /api/admin/payments   (Header: Authorization: Bearer <ADMIN_SECRET>)

const encoder = new TextEncoder();

const CREATE_TABLE =
  "CREATE TABLE IF NOT EXISTS payments (session_id TEXT PRIMARY KEY, amount_cents INTEGER NOT NULL, currency TEXT NOT NULL, created_at INTEGER NOT NULL)";

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", encoder.encode(text)));
}

async function isAuthorized(request, env) {
  if (!env.ADMIN_SECRET) return false;
  const header = request.headers.get("Authorization") || "";
  const given = header.startsWith("Bearer ") ? header.slice(7) : "";

  const a = await sha256(given);
  const b = await sha256(env.ADMIN_SECRET);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function onRequestGet({ request, env }) {
  if (!(await isAuthorized(request, env))) return json({ error: "Unauthorized" }, 401);

  await env.DB.prepare(CREATE_TABLE).run();

  const totals = await env.DB.prepare(
    "SELECT COALESCE(SUM(amount_cents), 0) AS total_cents, COUNT(*) AS count FROM payments"
  ).first();

  const list = await env.DB.prepare(
    "SELECT amount_cents, created_at FROM payments ORDER BY created_at DESC LIMIT 500"
  ).all();

  return json({
    total_cents: totals.total_cents,
    count: totals.count,
    payments: list.results,
  });
}
