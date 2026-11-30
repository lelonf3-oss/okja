// POST /api/checkout  { "amount": 5 }  ->  { "url": "https://checkout.stripe.com/..." }

const MIN_EUR = 1;
const MAX_EUR = 10000;

function json(body, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  });
}

export async function onRequestPost({ request, env }) {
  if (!env.STRIPE_SECRET_KEY) return json({ error: "Server not configured." }, 500);

  let body;
  try {
    body = await request.json();
  } catch {
    return json({ error: "Invalid request." }, 400);
  }

  // Server-side validation (never trust the browser)
  const euros = body && body.amount;
  if (typeof euros !== "number" || !Number.isFinite(euros) || euros < MIN_EUR || euros > MAX_EUR) {
    return json({ error: `Amount must be between €${MIN_EUR} and €${MAX_EUR}.` }, 400);
  }
  const cents = Math.round(euros * 100);

  const origin = new URL(request.url).origin;
  const params = new URLSearchParams();
  params.set("mode", "payment");
  params.set("success_url", `${origin}/thanks`);
  params.set("cancel_url", `${origin}/`);
  params.set("managed_payments[enabled]", "false");
  params.set("line_items[0][quantity]", "1");
  params.set("line_items[0][price_data][currency]", "eur");
  params.set("line_items[0][price_data][unit_amount]", String(cents));
  params.set("line_items[0][price_data][product_data][name]", "Help this little guy");

  const res = await fetch("https://api.stripe.com/v1/checkout/sessions", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${env.STRIPE_SECRET_KEY.trim()}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: params,
  });

  const session = await res.json();

  if (!res.ok || !session.url) {
    // Zeigt Stripes echte Fehlermeldung an, damit man den Grund sieht
    const msg = (session && session.error && session.error.message) || "Could not start checkout.";
    return json({ error: msg }, 502);
  }

  return json({ url: session.url });
}
