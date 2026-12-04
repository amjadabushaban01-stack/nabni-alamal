import { load } from "npm:cheerio@1.0.0";

type Attached = { url: string; kind: "image" | "video" };
type Story = {
  id: string; source: "site" | "facebook"; title: string; body: string;
  source_url: string; published_at: string; attachments: Attached[]; pending?: boolean;
};
type StoredMedia = { url: string; kind: Attached["kind"]; original: string };
const project = Deno.env.get("SUPABASE_URL")!;
const service = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const auth = { apikey: service, Authorization: "Bearer " + service };
const bucket = "hope-news-archive";
const worker = "https://nabni-alamal-facebook-sync.amjadabushaban01.workers.dev";
const fileLimit = 40_000_000;
const projectBudget = 800_000_000;
const types: Record<string, string> = {
  "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif",
  "video/mp4": "mp4", "video/webm": "webm"
};
const mediaHost = (host: string) => host === "engheshamghouf.com" || host === "nabni-alamal.onrender.com" || host.endsWith(".fbcdn.net");
const request = (url: string, options: RequestInit = {}) =>
  fetch(url, { ...options, signal: AbortSignal.timeout(20000) });

async function rpc(name: string, data: Record<string, unknown>) {
  const response = await request(project + "/rest/v1/rpc/" + name, {
    method: "POST", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify(data)
  });
  if (!response.ok) throw Error(name + " failed");
  return response.json();
}

function sourceUrl(value: string, hosts: (host: string) => boolean) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" && hosts(url.hostname) ? url.href : "";
  } catch {
    return "";
  }
}

async function siteStories(): Promise<Story[]> {
  const stories: Story[] = [];
  let pages = 1;
  for (let page = 1; page <= pages; page++) {
    const response = await request("https://engheshamghouf.com/wp-json/wp/v2/posts?per_page=25&_embed=wp:featuredmedia&page=" + page);
    if (!response.ok) throw Error("Official site feed unavailable");
    pages = Math.min(100, Number(response.headers.get("X-WP-TotalPages")) || 1);
    for (const post of await response.json()) {
      const $ = load(post.content?.rendered || "");
      $("script,style,svg,noscript,form").remove();
      const attachments: Attached[] = [];
      const add = (url: string, kind: Attached["kind"]) => {
        const href = sourceUrl(url, host => host === "engheshamghouf.com");
        if (href && !attachments.some(item => item.url === href)) attachments.push({ url: href, kind });
      };
      add(post._embedded?.["wp:featuredmedia"]?.[0]?.source_url, "image");
      $("img").each((_, element) => add($(element).attr("src") || "", "image"));
      $("video,video source").each((_, element) => add($(element).attr("src") || "", "video"));
      $("p,div,li,br,h1,h2,h3,h4").append("\n");
      const title = load(post.title?.rendered || "", {}, false).text().trim();
      stories.push({
        id: "site_" + post.id, source: "site", title,
        body: $("body").text().replace(/ *\n[ \n]*/g, "\n\n").trim(),
        published_at: new Date((post.date_gmt || post.date) + "Z").toISOString(),
        source_url: sourceUrl(post.link, host => host === "engheshamghouf.com"), attachments,
        pending: /youtube\.com|youtu\.be|facebook\.com\/.*(?:video|reel)/i.test(post.content?.rendered || "") &&
          !attachments.some(item => item.kind === "video")
      });
    }
  }
  return stories;
}

async function facebookStories(key: string, cursor?: string): Promise<{stories: Story[]; next: string | null; extended: boolean}> {
  let response = await request(worker + "/archive-feed" + (cursor ? "?after=" + encodeURIComponent(cursor) : ""), {
    headers: { "x-hope-archive-key": key }
  });
  const extended = response.ok;
  if (!extended && !cursor) response = await request(worker + "/news");
  if (!response.ok && !cursor) response = await request("https://nabni-alamal.onrender.com/facebook-media/posts.json");
  if (!response.ok) throw Error("Facebook feed unavailable");
  const payload = await response.json();
  if (!Array.isArray(payload.posts)) throw Error("Facebook feed invalid");
  const stories: Story[] = payload.posts.filter((post: Record<string, unknown>) =>
    typeof post.id === "string" && /^372459786188803_[0-9]+$/.test(post.id)
  ).map((post: Record<string, unknown>) => {
    const body = String(post.message || "").trim();
    const attachments: Attached[] = [];
    const add = (value: unknown, kind: Attached["kind"]) => {
      const href = sourceUrl(String(value || ""), mediaHost);
      if (href && !attachments.some(item => item.url === href)) attachments.push({ url: href, kind });
    };
    const picture = String(post.full_picture || "");
    add(/^\/facebook-media\/\d+\.webp$/.test(picture) ? "https://nabni-alamal.onrender.com" + picture : picture, "image");
    for (const item of (Array.isArray(post.archive_media) ? post.archive_media : [])) {
      if (item?.kind === "image" || item?.kind === "video") add(item.url, item.kind);
    }
    return {
      id: "facebook_" + post.id, source: "facebook",
      title: body.split("\n")[0].slice(0, 105) || "منشور من صفحة المهندس هشام",
      body, source_url: sourceUrl(String(post.permalink_url || ""), host => host === "facebook.com" || host.endsWith(".facebook.com")),
      published_at: String(post.created_time || ""), attachments,
      pending: !extended || (post.video === true && !attachments.some(item => item.kind === "video"))
    };
  });
  return { stories, next: payload.next_cursor || null, extended };
}

async function store(item: Attached, story: Story, remaining: number) {
  // Validate every redirect before following it so ingest only requests approved media hosts.
  let url = item.url;
  let response: Response | undefined;
  for (let i = 0; i < 4; i++) {
    if (!sourceUrl(url, mediaHost)) throw Error("Invalid media host");
    const address=new URL(url);
    if(address.hostname==="nabni-alamal.onrender.com"&&!/^\/facebook-media\/\d+\.webp$/.test(address.pathname)){
      throw Error("Invalid snapshot media path");
    }
    response = await request(url, { redirect: "manual" });
    if (response.status < 300 || response.status >= 400) break;
    const redirect = response.headers.get("location");
    if (!redirect) throw Error("Missing media redirect");
    url = new URL(redirect, url).href;
    response = undefined;
  }
  if (!response?.ok || !response.body) throw Error("Media unavailable");
  const type = response.headers.get("content-type")?.split(";")[0].trim() || "";
  const size = Number(response.headers.get("content-length"));
  if (!types[type] || !type.startsWith(item.kind + "/") || !Number.isSafeInteger(size) ||
    size <= 0 || size > fileLimit || size > remaining) {
    await response.body.cancel();
    throw Error("Media exceeds limits or has an unsupported type");
  }
  const key = new URL(item.url);
  // CDN query parameters can change when Meta renews its signed URLs.
  const canonical = key.origin + key.pathname;
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(canonical));
  const name = Array.from(new Uint8Array(digest)).slice(0, 12).map(x => x.toString(16).padStart(2, "0")).join("");
  const path = story.id + "/" + name + "." + types[type];
  let bytes=0;
  const limit = new TransformStream<Uint8Array, Uint8Array>({
    transform(chunk, controller) {
      bytes += chunk.length;
      if (bytes > size) throw Error("Unexpected media length");
      controller.enqueue(chunk);
    }
  });
  const stored = await request(project + "/storage/v1/object/" + bucket + "/" + path, {
    method: "POST", headers: { ...auth, "Content-Type": type, "x-upsert": "true", "Cache-Control": "max-age=86400" },
    body: response.body.pipeThrough(limit)
  });
  if (!stored.ok) throw Error("Media storage rejected upload");
  return { size, media: { url: "/storage/v1/object/public/" + bucket + "/" + path,
    kind: item.kind, original: canonical } };
}

async function archive(stories: Story[]) {
  const result = { saved: 0, copied: 0, pending: 0, failures: 0 };
  let usage = Number(await rpc("hope_news_storage_usage", {}));
  if (!stories.length) return result;
  const ids=stories.map(story=>story.id).filter(id=>/^(site|facebook)_[0-9]+(_[0-9]+)?$/.test(id));
  if (!ids.length) return result;
  const response = await request(project + "/rest/v1/hope_public_news_archive?select=id,media,media_pending&id=in.(" + ids.join(",") + ")", { headers: auth });
  if (!response.ok) throw Error("Archive index unavailable");
  const previous = new Map<string, { media: StoredMedia[]; media_pending: boolean }>(
    (await response.json()).map((row: { id: string; media: StoredMedia[]; media_pending: boolean }) => [row.id, row])
  );
  const started = Date.now();
  let attempts = 0;
  for (const story of stories) {
    if (!story.source_url || !Number.isFinite(Date.parse(story.published_at))) continue;
    const old = previous.get(story.id);
    if (old && !old.media_pending) continue;
    const media = [...(old?.media || [])];
    let pending = Boolean(story.pending);
    for (const item of story.attachments) {
      const source = new URL(item.url);
      if (media.some(file => file.original === source.origin + source.pathname)) continue;
      if (Date.now() - started > 65000 || attempts >= 32) { pending = true; continue; }
      attempts++;
      try {
        const saved = await store(item, story, projectBudget - usage);
        media.push(saved.media);
        usage += saved.size;
        result.copied++;
      } catch { pending = true; result.failures++; }
    }
    const saved = await request(project + "/rest/v1/hope_public_news_archive", {
      method: "POST",
      headers: { ...auth, "Content-Type": "application/json", Prefer: "resolution=merge-duplicates,return=minimal" },
      body: JSON.stringify({ id: story.id, source: story.source, title: story.title, body: story.body,
        source_url: story.source_url, published_at: story.published_at, media, media_pending: pending })
    });
    if (saved.ok) { result.saved++; if (pending) result.pending++; }
    else result.failures++;
  }
  return result;
}

Deno.serve(async request => {
  if (request.method !== "POST") return Response.json({ error: "Method not allowed" }, { status: 405 });
  const key = request.headers.get("x-hope-archive-key") || "";
  if (!/^[a-f0-9]{64}$/.test(key) || !await rpc("hope_archive_key_valid", { candidate: key })) {
    return Response.json({ error: "Not authorized" }, { status: 401 });
  }
  const mode = new URL(request.url).searchParams.get("source");
  try {
    if (mode === "site") return Response.json(await archive(await siteStories()));
    const progress = project + "/rest/v1/hope_news_archive_progress";
    let cursor: string | undefined;
    if (mode === "history") {
      const response = await request(progress + "?source=eq.facebook&select=cursor,completed", { headers: auth });
      if (!response.ok) throw Error("History state unavailable");
      const [state] = await response.json();
      if (state?.completed) return Response.json({ completed: true });
      cursor = state?.cursor || undefined;
    }
    const feed = await facebookStories(key, cursor);
    const result = await archive(feed.stories);
    if (mode === "history" && feed.extended) {
      const checked = await request(progress, { method:"POST", headers:{ ...auth, "Content-Type":"application/json",
        Prefer:"resolution=merge-duplicates,return=minimal" },
        body:JSON.stringify({source:"facebook",cursor:feed.next,completed:!feed.next}) });
      if (!checked.ok) throw Error("History checkpoint failed");
    }
    return Response.json(result);
  } catch {
    return Response.json({ error: "Archive source temporarily unavailable" }, { status: 502 });
  }
});
