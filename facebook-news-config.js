window.HOPE_FACEBOOK_NEWS_URL = "https://nabni-alamal-facebook-sync.amjadabushaban01.workers.dev/news";

(() => {
  const pageId = '372459786188803';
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
    const posts = latest.length ? latest : [...archive.values()];
    const archived = [...archive.values()];
    for (const receive of subscribers) receive(posts, live, archived);
  }

  async function request(url) {
    const response = await fetch(url, {credentials:'omit', signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('Facebook feed unavailable');
    return normalize(await response.json());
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
    } finally {
      busy = false;
      const state = JSON.stringify([live, latest]);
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
    for (const post of posts) archive.set(post.id, post);
    if (archive.size) notify();
  }).catch(() => {});
  refresh();
  setInterval(refresh, 60000);
})();
