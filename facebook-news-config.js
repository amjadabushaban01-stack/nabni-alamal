window.HOPE_FACEBOOK_NEWS_URL = "https://nabni-alamal-facebook-sync.amjadabushaban01.workers.dev/news";

(() => {
  const pageId = '372459786188803';
  const archiveOrigin = 'https://mdayxgtxannasfmfhnva.supabase.co';
  const archiveApiKey = 'sb_publishable_a7zd4PFpYf2-YtJstDOWtg_KKGJdL0t';
  const subscribers = new Set();
  const archive = new Map();
  const cacheKey = 'hopeOfficialFacebookPosts';
  let latest = [];
  try { latest = normalize(JSON.parse(localStorage.getItem(cacheKey))); } catch {}
  let live = false;
  let busy = false;
  let notifiedState;

  function trustedUrl(value, image = false) {
    if (image && /^\/facebook-media\/\d+\.webp$/.test(value)) return value;
    try {
      const url = new URL(value);
      if (url.protocol !== 'https:') return '';
      if (image && url.origin === archiveOrigin &&
          url.pathname.startsWith('/storage/v1/object/public/hope-news-archive/')) return url.href;
      const host = url.hostname;
      const isFacebook = host === 'facebook.com' || host.endsWith('.facebook.com');
      const isFacebookImage = host.endsWith('.fbcdn.net') || host === 'fbcdn.net';
      return (isFacebook || (image && isFacebookImage)) ? url.href : '';
    } catch {
      return '';
    }
  }

  function normalize(payload) {
    if (!Array.isArray(payload?.posts)) return [];
    return [...new Map(payload.posts.filter(post =>
      typeof post?.id === 'string' && new RegExp('^' + pageId + '_[0-9]+$').test(post.id) &&
      trustedUrl(post.permalink_url)
    ).map(post => [post.id, {
      id: post.id,
      message: String(post.message || ''),
      created_time: String(post.created_time || ''),
      full_picture: trustedUrl(post.full_picture, true),
      permalink_url: trustedUrl(post.permalink_url),
      video: post.video === true
    }])).values()].sort((a, b) => Date.parse(b.created_time) - Date.parse(a.created_time));
  }

  function notify() {
    const posts = normalize({posts: [...archive.values(), ...latest]});
    const archived = [...archive.values()];
    for (const receive of subscribers) receive(posts, live, archived);
  }

  async function request(url) {
    const response = await fetch(url, {credentials:'omit', signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('Facebook feed unavailable');
    return normalize(await response.json());
  }

  async function refreshArchive() {
    const query = new URLSearchParams({
      select: 'id,body,published_at,source_url,media',
      source: 'eq.facebook',
      order: 'published_at.desc,id.desc',
      limit: '25'
    });
    const response = await fetch(archiveOrigin + '/rest/v1/hope_public_news_archive?' + query, {
      headers: {apikey: archiveApiKey}, credentials: 'omit', signal: AbortSignal.timeout(8000)
    });
    if (!response.ok) return;
    const stories = await response.json();
    const posts = normalize({posts: stories.map(story => {
      const path = story.media?.find(item => item.kind === 'image')?.url;
      return {
        id: story.id.replace(/^facebook_/, ''),
        message: story.body,
        created_time: story.published_at,
        permalink_url: story.source_url,
        full_picture: path ? archiveOrigin + path : '',
        video: story.media?.some(item => item.kind === 'video') ||
          /\/(reel|videos)\//.test(story.source_url)
      };
    })});
    for (const post of posts) {
      if (!post.full_picture) post.full_picture = archive.get(post.id)?.full_picture || '';
      archive.set(post.id, post);
    }
  }

  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      const next = await request(window.HOPE_FACEBOOK_NEWS_URL);
      if (!next.length) throw Error('Facebook feed empty');
      latest = next;
      live = true;
      try { localStorage.setItem(cacheKey, JSON.stringify({posts: next})); } catch {}
    } catch {
      live = false;
      await refreshArchive().catch(() => {});
    } finally {
      busy = false;
      const state = JSON.stringify([live, latest, [...archive.values()]]);
      if (state !== notifiedState) {
        notifiedState = state;
        notify();
      }
    }
  }

  window.hopeOfficialFacebook = {
    subscribe(receive) {
      subscribers.add(receive);
      if (latest.length || archive.size) notify();
    },
    fallbackPhoto(postId) {
      return archive.get(postId)?.full_picture || '';
    }
  };

  request('/facebook-media/posts.json').then(posts => {
    for (const post of posts) {
      const saved = archive.get(post.id);
      if (!saved) archive.set(post.id, post);
      else if (!saved.full_picture) saved.full_picture = post.full_picture;
    }
    if (archive.size) notify();
  }).catch(() => {});
  refresh();
  setInterval(refresh, 60000);
})();
