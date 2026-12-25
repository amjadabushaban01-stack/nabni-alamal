(() => {
  function init() {
    const hero = document.getElementById('home');
    const art = hero?.querySelector('.heroArt');
    const title = document.getElementById('newHeroTitle');
    const description = document.getElementById('newHeroText');
    const action = document.getElementById('newHeroAction');
    const feed = window.hopeOfficialFacebook;
    if (!art || !title || !description || !action || !feed) return;

    const albumSlides = Array.from(document.querySelectorAll('#visual [data-hero-photo]'), link => ({
      id: link.href,
      image: link.querySelector('img').getAttribute('src'),
      link: link.href,
      title: 'من ألبوم فريق نبني الأمل',
      summary: 'صور ميدانية من مبادرات فريق المهندس هشام في غزة.',
      album: true
    }));

    const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');
    const originalSlide = window.hopeSlide;
    const originalAction = action.onclick;
    const originalActionText = action.textContent;
    const originalNodes = [...art.childNodes];
    const tabs = [...document.querySelectorAll('.heroTabs button')];
    const frame = document.createElement('div');
    frame.className = 'hopeLiveFrame';
    const controls = document.createElement('div');
    controls.className = 'hopeLiveControls';
    const dots = document.createElement('div');
    dots.className = 'hopeLiveDots';

    let slides = [];
    let index = 0;
    let displayed;
    let request = 0;
    let deckKey = '';
    let touchStart;
    let manualPause = reduceMotion.matches;
    let hovering = false;

    function button(label, text, click) {
      const control = document.createElement('button');
      control.type = 'button';
      control.setAttribute('aria-label', label);
      control.textContent = text;
      control.addEventListener('click', click);
      return control;
    }

    const previous = button('الصورة السابقة', '›', () => show(index - 1));
    const next = button('الصورة التالية', '‹', () => show(index + 1));
    const pause = button('', '', () => {
      manualPause = !manualPause;
      updateControls();
    });
    controls.append(previous, dots, next, pause);

    function updateControls() {
      controls.hidden = slides.length < 2;
      pause.textContent = manualPause ? '▶' : 'Ⅱ';
      pause.setAttribute('aria-label', manualPause ? 'تشغيل العرض' : 'إيقاف العرض');
      [...dots.children].forEach((dot, i) => {
        dot.setAttribute('aria-current', String(slides[i]?.id === displayed));
      });
      tabs.forEach((tab, i) => tab.classList.toggle('selected', slides[i]?.id === displayed));
    }

    function rebuildDots() {
      const focusedIndex = [...dots.children].indexOf(document.activeElement);
      dots.replaceChildren(...slides.map((_, i) => {
        const dot = button('الصورة ' + (i + 1), '', () => show(i));
        dot.className = 'hopeDot';
        return dot;
      }));
      if (focusedIndex >= 0) (dots.children[focusedIndex] || next).focus({preventScroll:true});
      updateControls();
    }

    function show(target) {
      if (!slides.length) return;
      index = (target + slides.length) % slides.length;
      const slide = slides[index];
      const pending = ++request;
      const photo = new Image();
      photo.className = 'hopeLivePhoto';
      photo.alt = slide.title;
      photo.decoding = 'async';
      photo.referrerPolicy = 'no-referrer';
      const fallback = feed.fallbackPhoto(slide.id);
      photo.onload = () => {
        if (pending !== request) return;
        if (!art.classList.contains('hopeLiveArt')) {
          art.classList.add('hopeLiveArt');
          art.replaceChildren(frame, controls);
        }
        frame.replaceChildren(photo);
        displayed = slide.id;
        title.textContent = slide.title;
        description.textContent = slide.summary;
        action.textContent = slide.album ? 'شاهد الصورة على فيسبوك' :
          slide.pageLink ? 'صفحة الفريق على فيسبوك' : 'عرض المنشور الأصلي';
        action.onclick = () => window.open(slide.link, '_blank', 'noopener,noreferrer');
        updateControls();
      };
      photo.onerror = () => {
        if (pending !== request) return;
        if (fallback && photo.getAttribute('src') !== fallback) {
          photo.src = fallback;
          return;
        }
        slides.splice(index, 1);
        if (slides.length) {
          rebuildDots();
          show(index);
        } else {
          displayed = undefined;
          art.classList.remove('hopeLiveArt');
          art.replaceChildren(...originalNodes);
          originalSlide(0);
          action.textContent = originalActionText;
          action.onclick = originalAction;
        }
      };
      photo.src = slide.image;
    }

    function refresh(posts) {
      const photos = posts.filter(post => post.full_picture).slice(0, 5).map(post => {
        const message = post.message.trim();
        const line = post.title || message.split('\n').find(part => part.trim()) || 'من مبادرات نبني الأمل';
        const words = line.trim().split(/\s+/);
        return {
          id: post.id,
          image: post.full_picture,
          link: post.permalink_url,
          pageLink: post.pageLink,
          title: words.slice(0, 12).join(' ') + (words.length > 12 ? '…' : ''),
          summary: message.length > 180 ? message.slice(0, 180).trimEnd() + '…' : message
        };
      });
      const updated = [...photos, ...albumSlides];
      const key = JSON.stringify(updated);
      if (!updated.length || key === deckKey) return;
      deckKey = key;
      const current = slides[index]?.id;
      const wasAlbumOnly = slides.every(slide => slide.album);
      slides = updated;
      rebuildDots();
      const keptIndex = wasAlbumOnly && photos.length ? -1 : slides.findIndex(slide => slide.id === current);
      show(Math.max(0, keptIndex));
    }

    window.hopeSlide = i => {
      if (slides[i]) show(i);
      else if (slides.length) show(i % slides.length);
      else originalSlide(i);
    };
    hero.addEventListener('mouseenter', () => { hovering = true; });
    hero.addEventListener('mouseleave', () => { hovering = false; });
    frame.addEventListener('touchstart', event => {
      touchStart = event.changedTouches[0];
    }, {passive:true});
    frame.addEventListener('touchend', event => {
      if (!touchStart) return;
      const end = event.changedTouches[0];
      const x = end.clientX - touchStart.clientX;
      const y = end.clientY - touchStart.clientY;
      touchStart = undefined;
      if (Math.abs(x) > 45 && Math.abs(x) > Math.abs(y)) show(index + (x > 0 ? 1 : -1));
    }, {passive:true});
    setInterval(() => {
      if (slides.length > 1 && !hovering && !manualPause && !hero.contains(document.activeElement) && !document.hidden) {
        show(index + 1);
      }
    }, 6000);

    refresh([]);
    feed.subscribe(refresh);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init);
  else init();
})();
