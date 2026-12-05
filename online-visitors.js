'use strict';

(() => {
  if (window.top !== window || new URLSearchParams(location.search).has('admin-embed')) return;

  const key = 'hope-online-visitor-v1';
  let visitorId = crypto.randomUUID();
  let pending = false;

  async function reportPresence() {
    if (pending || document.visibilityState !== 'visible') return;

    try {
      const savedId = localStorage.getItem(key);
      if (/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(savedId || '')) {
        visitorId = savedId;
      } else {
        localStorage.setItem(key, visitorId);
      }
    } catch {
      // Keep a temporary identifier when storage is unavailable.
    }

    pending = true;
    try {
      await fetch('https://mdayxgtxannasfmfhnva.supabase.co/rest/v1/rpc/hope_visitor_heartbeat', {
        method: 'POST',
        credentials: 'omit',
        headers: {
          apikey: 'sb_publishable_a7zd4PFpYf2-YtJstDOWtg_KKGJdL0t',
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ visitor_id: visitorId }),
        signal: AbortSignal.timeout(10000)
      });
    } catch {
      // The next interval retries after a connection interruption.
    } finally {
      pending = false;
    }
  }

  document.addEventListener('visibilitychange', reportPresence);
  window.addEventListener('pageshow', reportPresence);
  setInterval(reportPresence, 30000);
  reportPresence();
})();
