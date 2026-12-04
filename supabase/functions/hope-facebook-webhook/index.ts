const pageId = "372459786188803";
const encoder = new TextEncoder();

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  if (left.length !== right.length) return false;
  let mismatch = 0;
  for (let i = 0; i < left.length; i++) mismatch |= left[i] ^ right[i];
  return mismatch === 0;
}

async function signedByMeta(body: ArrayBuffer, signature: string, secret: string) {
  if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return false;
  const key = await crypto.subtle.importKey(
    "raw", encoder.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]
  );
  const expected = new Uint8Array(await crypto.subtle.sign("HMAC", key, body));
  const supplied = Uint8Array.from(signature.slice(7).match(/../g)!, pair => parseInt(pair, 16));
  return sameBytes(expected, supplied);
}

Deno.serve(async request => {
  const url = new URL(request.url);
  if (request.method === "GET") {
    const expected = Deno.env.get("META_WEBHOOK_VERIFY_TOKEN");
    const supplied = url.searchParams.get("hub.verify_token") || "";
    const challenge = url.searchParams.get("hub.challenge");
    if (!expected) return new Response("Webhook not configured", { status: 503 });
    if (url.searchParams.get("hub.mode") !== "subscribe" || !challenge ||
        !sameBytes(encoder.encode(expected), encoder.encode(supplied))) {
      return new Response("Forbidden", { status: 403 });
    }
    return new Response(challenge, { headers: { "Content-Type": "text/plain" } });
  }

  if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });
  const secret = Deno.env.get("META_APP_SECRET");
  if (!secret) return new Response("Webhook not configured", { status: 503 });
  const signature = request.headers.get("x-hub-signature-256") || "";
  if (!/^sha256=[a-f0-9]{64}$/.test(signature)) return new Response("Forbidden", { status: 403 });
  const body = await request.arrayBuffer();
  if (!await signedByMeta(body, signature, secret)) return new Response("Forbidden", { status: 403 });

  let payload;
  try { payload = JSON.parse(new TextDecoder().decode(body)); }
  catch { return new Response("Invalid JSON", { status: 400 }); }

  const entries = Array.isArray(payload?.entry) ? payload.entry : [];
  const hasNewPost = payload?.object === "page" && entries.some(entry =>
    String(entry?.id) === pageId && Array.isArray(entry.changes) && entry.changes.some(change =>
      change?.field === "feed" && change.value?.verb === "add" &&
      ["post", "photo", "video", "status", "link", "share", "album", "reel"].includes(change.value.item) &&
      String(change.value.post_id || "").startsWith(pageId + "_")
    )
  );
  if (!hasNewPost) return new Response("OK");

  // Queue the existing archive job so the callback can acknowledge Meta promptly.
  try {
    const key = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
    const queued = await fetch(Deno.env.get("SUPABASE_URL") + "/rest/v1/rpc/hope_run_news_archive", {
      method: "POST",
      headers: { apikey: key, authorization: "Bearer " + key, "Content-Type": "application/json" },
      body: JSON.stringify({ feed: "facebook" }),
      signal: AbortSignal.timeout(3000)
    });
    if (queued.ok) return new Response("OK");
  } catch {
    // A non-success response allows Meta to retry. The scheduled job also catches missed posts.
  }
  return new Response("Archive temporarily unavailable", { status: 503 });
});
