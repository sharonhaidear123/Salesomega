// Google AdSense. Runs only on public pages (never on /app: messages, addresses, sign-in) and only when configured.
{
  const cfg = globalThis.SITE?.ads, allowed = location.pathname !== '/app';
  globalThis.showAd = (box) => {
    if (!box || !cfg || !allowed) return box?.remove();
    const q = (globalThis.adsbygoogle ??= []);
    if (!document.getElementById('gads')) { q.requestNonPersonalizedAds = 1; const s = document.createElement('script'); s.id = 'gads'; s.async = true; s.crossOrigin = 'anonymous'; s.src = 'https://pagead2.googlesyndication.com/pagead/js/adsbygoogle.js?client=' + cfg.client; document.head.append(s); }
    box.innerHTML = '<small>Advertisement</small>'; const i = document.createElement('ins'); i.className = 'adsbygoogle'; i.style.display = 'block'; Object.assign(i.dataset, { adClient: cfg.client, adSlot: cfg.slot, adFormat: 'auto', fullWidthResponsive: 'true' }); box.append(i); q.push({});
  };
  document.querySelectorAll('.ad[data-static]').forEach(showAd);
}
