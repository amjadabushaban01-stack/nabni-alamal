window.HOPE_FACEBOOK_NEWS_URL = "https://nabni-alamal-facebook-sync.amjadabushaban01.workers.dev/news";

(() => {
  const pageId = '372459786188803';
  const archiveOrigin = 'https://mdayxgtxannasfmfhnva.supabase.co';
  const archiveApiKey = 'sb_publishable_a7zd4PFpYf2-YtJstDOWtg_KKGJdL0t';
  const subscribers = new Set();
  const archive = new Map();
  const snapshot = new Map();
  const cacheKey = 'hopeOfficialFacebookPosts';
  let latest = [];
  try { latest = normalize(JSON.parse(localStorage.getItem(cacheKey))); } catch {}
  let live = false;
  let busy = false;
  let notifiedState;
  let current = [];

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

  function normalize(payload, allowPagePosts = false) {
    if (!Array.isArray(payload?.posts)) return [];
    return [...new Map(payload.posts.filter(post =>
      typeof post?.id === 'string' &&
      (new RegExp('^' + pageId + '_[0-9]+$').test(post.id) || (allowPagePosts && /^facebook-embed-\d+$/.test(post.id))) &&
      trustedUrl(post.permalink_url)
    ).map(post => [post.id, {
      id: post.id,
      title: String(post.title || ''),
      message: String(post.message || ''),
      created_time: String(post.created_time || ''),
      full_picture: trustedUrl(post.full_picture, true),
      permalink_url: trustedUrl(post.permalink_url),
      video: post.video === true,
      pageLink: post.id.startsWith('facebook-embed-')
    }])).values()].sort((a, b) => Date.parse(b.created_time) - Date.parse(a.created_time));
  }

  function notify() {
    const merged = new Map(snapshot);
    for (const post of [...archive.values(), ...latest]) {
      const saved = merged.get(post.id);
      merged.set(post.id, {
        ...post,
        title: post.title || saved?.title || '',
        message: post.message || saved?.message || '',
        full_picture: snapshot.get(post.id)?.full_picture || post.full_picture || saved?.full_picture || ''
      });
    }
    const directDates = new Set([...merged.values()].filter(post => !post.pageLink)
      .map(post => Date.parse(post.created_time)));
    const posts = normalize({posts: [...merged.values()].filter(post =>
      !post.pageLink || !directDates.has(Date.parse(post.created_time))
    )}, true);
    const state = JSON.stringify([live, posts]);
    if (state === notifiedState) return;
    notifiedState = state;
    current = posts;
    for (const receive of subscribers) receive(posts, live);
  }

  async function request(url, allowPagePosts = false) {
    const response = await fetch(url, {credentials:'omit', signal:AbortSignal.timeout(15000)});
    if (!response.ok) throw Error('Facebook feed unavailable');
    return normalize(await response.json(), allowPagePosts);
  }

  async function refreshArchive() {
    const query = new URLSearchParams({
      select: 'id,title,body,published_at,source_url,media',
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
        title: story.title,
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

  async function refreshLive() {
    try {
      const next = await request(window.HOPE_FACEBOOK_NEWS_URL);
      if (!next.length) throw Error('Facebook feed empty');
      latest = next;
      live = true;
      try { localStorage.setItem(cacheKey, JSON.stringify({posts: next})); } catch {}
    } catch {
      live = false;
    }
  }

  async function refresh() {
    if (busy) return;
    busy = true;
    try {
      await Promise.all([
        refreshArchive().catch(() => {}).then(notify),
        refreshLive().then(notify)
      ]);
    } finally {
      busy = false;
    }
  }

  window.hopeOfficialFacebook = {
    subscribe(receive) {
      subscribers.add(receive);
      if (notifiedState !== undefined) receive(current, live);
    },
    fallbackPhoto(postId) {
      return snapshot.get(postId)?.full_picture || archive.get(postId)?.full_picture || '';
    }
  };

  request('/facebook-media/posts.json', true).then(posts => {
    for (const post of posts) snapshot.set(post.id, post);
    notify();
  }).catch(() => {});
  if (latest.length) notify();
  refresh();
  setInterval(refresh, 60000);
})();
