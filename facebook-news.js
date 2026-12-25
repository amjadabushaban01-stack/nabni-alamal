(() => {
  const feed = window.hopeOfficialFacebook;
  const anchor = document.getElementById('posts');
  const archive = document.getElementById('archive');
  const gallery = document.getElementById('facebookGallery');
  const query = document.getElementById('query');
  const filter = document.getElementById('filter');
  if (!feed || !anchor || !archive) return;

  const style = document.createElement('style');
  style.textContent = '#archive #posts,#visual #mediaWall,#visual #mediaEmpty,#visual .officialMediaHidden{display:none!important}.hopeFbCard img{display:block;width:100%;aspect-ratio:16/10;object-fit:contain;background:#eaf3fa;border-radius:10px}.hopeFbCard p{white-space:pre-wrap;overflow-wrap:anywhere}.hopeFbCard iframe{width:100%;min-height:240px;border:0}.hopeFbCard a{display:inline-block;color:#07578f;font-weight:bold}';
  document.head.append(style);
  const previousMediaHeading = document.getElementById('mediaWall')?.previousElementSibling;
  previousMediaHeading?.classList.add('officialMediaHidden');
  const status = document.createElement('p');
  status.setAttribute('role', 'status');
  status.textContent = 'جاري جلب منشورات صفحة المهندس هشام…';
  const list = document.createElement('div');
  list.className = 'grid archive';
  const fullArchive=document.getElementById('hopeFullArchiveLink') || document.createElement('a');
  fullArchive.href='/news-archive.html';
  fullArchive.textContent='عرض الأرشيف المحفوظ ←';
  fullArchive.className='tile';
  fullArchive.style.cssText='display:inline-block;margin-block:10px;color:#12558c;font-weight:700';
  anchor.before(fullArchive,status,list);
  let posts = [];
  const featuredReels = new Map([
    ['1864230258146903', 'دعوة لدعم مبادرات إطعام الأسر في غزة'],
    ['1654017889804079', 'خيمة ومساعدات غذائية وصحية لأيتام غزة'],
    ['1656900372553934', 'مأوى لأسرة نازحة في غزة بدعم من مصر']
  ]);

  function videoFrame(post, title) {
    const frame = document.createElement('iframe');
    frame.title = title;
    frame.loading = 'lazy';
    frame.allow = 'autoplay; encrypted-media; picture-in-picture';
    frame.allowFullscreen = true;
    frame.src = 'https://www.facebook.com/plugins/video.php?href=' + encodeURIComponent(post.permalink_url) + '&show_text=false&width=500';
    return frame;
  }

  function card(post, showText = true) {
    const article = document.createElement('article');
    article.className = 'tile hopeFbCard';
    const reelId = new URL(post.permalink_url).pathname.match(/^\/reel\/(\d+)\/?$/)?.[1];
    const featuredTitle = featuredReels.get(reelId);
    const title = featuredTitle || post.title;
    const date = document.createElement('span');
    date.className = 'tag';
    date.textContent = featuredTitle ? 'فيديو' : (post.video ? 'فيديو · ' : '') + post.created_time.slice(0,10);
    article.append(date);
    if (title) {
      const heading = document.createElement('h3');
      heading.textContent = title;
      article.append(heading);
    }
    const cover = featuredTitle ? '/facebook-media/' + reelId + '.webp' : post.full_picture;
    if (cover) {
      const image = document.createElement('img');
      image.loading = 'lazy';
      image.decoding = 'async';
      image.alt = title || 'صورة من صفحة المهندس هشام';
      image.referrerPolicy = 'no-referrer';
      image.onerror = () => {
        const fallback = feed.fallbackPhoto(post.id);
        if (fallback && image.getAttribute('src') !== fallback) image.src = fallback;
        else image.remove();
      };
      image.src = cover;
      article.append(image);
    }
    if (featuredTitle && showText) {
      article.append(videoFrame(post, title));
    } else if (post.video && !post.pageLink) {
      const button = document.createElement('button');
      button.textContent = 'تشغيل الفيديو';
      button.onclick = () => button.replaceWith(videoFrame(post, title || 'فيديو من صفحة المهندس هشام'));
      article.append(button);
    }
    if (showText) {
      const text = document.createElement('p');
      text.textContent = post.message || 'منشور من صفحة المهندس هشام';
      article.append(text);
    }
    const link = document.createElement('a');
    link.href = post.permalink_url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    link.textContent = post.pageLink ? 'صفحة الفريق على فيسبوك ↗' : 'عرض المنشور على فيسبوك ↗';
    article.append(link);
    return article;
  }

  function drawResults() {
    const term = (query?.value || '').trim().toLowerCase();
    const category = filter?.value || 'all';
    const results = posts.filter(post => {
      if (term && !(post.title + ' ' + post.message).toLowerCase().includes(term)) return false;
      if (category === 'video') return post.video;
      if (category === 'photo') return Boolean(post.full_picture) && !post.video;
      if (category === 'news') return !post.video;
      return true;
    });
    list.replaceChildren(...results.map(post => card(post)));
    if (!results.length && posts.length) list.textContent = 'لا توجد منشورات مطابقة.';
  }

  query?.addEventListener('input', drawResults);
  filter?.addEventListener('change', drawResults);
  let galleryKey = '';
  feed.subscribe((items, live) => {
    posts = items;
    drawResults();
    const media = posts.filter(post => post.full_picture || post.video).slice(0, 9);
    const nextKey = JSON.stringify(media.map(post => [post.id, post.full_picture]));
    if (gallery && galleryKey !== nextKey) {
      gallery.replaceChildren(...media.map(post => card(post, false)));
      galleryKey = nextKey;
    }
    status.textContent = live ? 'المصدر: صفحة المهندس هشام الرسمية على فيسبوك'
      : posts.length ? 'أحدث المنشورات المتاحة من أرشيف صفحة المهندس هشام'
      : 'يمكنك متابعة المنشورات من صفحة المهندس هشام على فيسبوك.';
  });
})();

(() => {
  const projects = document.getElementById('hopeProjects');
  if (!projects) return;

  const style = document.createElement('style');
  style.textContent = '.campaignPhoto{display:block;margin:0 0 12px}.campaignPhoto img{display:block;width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:8px}.campaignPhoto figcaption{font-size:.85em;line-height:1.5;margin-top:4px;color:#376080}';
  document.head.append(style);

  function addProjectPhotos(sources) {
    for (const card of projects.querySelectorAll('.newtile')) {
      const title = card.querySelector('h3')?.textContent.trim();
      const artwork = card.querySelector('.campaignArt');
      if (!artwork || !Object.hasOwn(sources, title)) continue;
      const photo = sources[title];
      const figure = document.createElement('figure');
      figure.className = 'campaignPhoto';
      const link = document.createElement('a');
      link.href = photo.source;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      const image = document.createElement('img');
      image.loading = 'lazy';
      image.alt = photo.caption;
      image.src = photo.image;
      image.addEventListener('error', () => figure.replaceWith(artwork), {once:true});
      const caption = document.createElement('figcaption');
      caption.textContent = photo.caption;
      link.append(image, caption);
      figure.append(link);
      artwork.replaceWith(figure);
    }
  }

  fetch('/campaign-media/sources.json').then(response => {
    if (!response.ok) throw Error('Campaign photos unavailable');
    return response.json();
  }).then(sources => {
    addProjectPhotos(sources);
    new MutationObserver(() => addProjectPhotos(sources)).observe(projects, {childList:true});
  }).catch(() => {});
})();
