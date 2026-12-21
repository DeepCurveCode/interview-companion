/* Keep on top (21/12/2026): one button on every page puts the page you are reading in a small window that stays above every other
   window, including the call and other apps, while you change pages or apps. It is Chrome's Document Picture-in-Picture: the small
   window holds the same app in a frame, so you can also change page inside it. It closes with its button, or when the window that
   opened it closes or reloads. The Coach opens straight there next time if you pinned it last time. */
'use strict';
(() => {
  const ACT = IC.act;
  const framed = (() => { try { return window.top !== window.self; } catch { return true; } })();
  const can = 'documentPictureInPicture' in window;
  if (!can && !framed) return; // other browsers: no button
  const PIN = '<svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><path d="M9 3h6l-1 7 4 4H6l4-4-1-7Z"/><path d="M12 14v7"/></svg>';
  const pinned = () => can && !!documentPictureInPicture.window;
  const coach = (h) => h.startsWith('#/coach/');

  /* the small window: the same app in a frame, at the hash given */
  const open = async (hash, coachSize) => {
    const pw = await documentPictureInPicture.requestWindow({ width: Math.min(coachSize ? 460 : 520, screen.availWidth), height: Math.min(coachSize ? 820 : 760, screen.availHeight - 60) });
    // the same look as this window: Chrome calls the small window dark, so «system» would turn dark there even on a light Mac
    const th = document.documentElement.dataset.theme, look = th === 'dark' || (th === 'system' && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light';
    const d = pw.document; d.title = document.title; d.documentElement.style.colorScheme = look;
    d.body.style.cssText = 'margin:0;height:100vh;overflow:hidden;background:' + getComputedStyle(document.body).backgroundColor;
    const f = d.createElement('iframe'); f.src = location.origin + location.pathname + hash; f.title = document.title; f.allow = 'microphone; autoplay; clipboard-write';
    f.style.cssText = 'border:0;width:100%;height:100%;display:block;color-scheme:' + look; d.body.append(f);
    f.addEventListener('load', () => { try { const r = f.contentDocument.documentElement; if (r.dataset.theme === 'system') r.dataset.theme = look; } catch {} });
    pw.addEventListener('pagehide', () => setTimeout(paint, 0)); paint(); return pw;
  };
  IC.onTop = { can, framed, open, pinned };

  /* a popup (the Coach's own window) closes the small window when it closes: it stays open, small, out of the way */
  const shrink = () => {
    if (!(window.opener && window.name)) return;
    try { resizeTo(360, 170); moveTo(0, screen.availHeight - 170); } catch {}
    const n = document.createElement('div'); n.className = 'ontop-note';
    n.innerHTML = '<b>The page is on top.</b><span>Keep this little window open: closing it also closes the window on top.</span>';
    document.body.append(n);
  };

  ACT.onTop = async () => {
    if (framed) { if (coach(location.hash)) IC.store.set('coachOnTop', false); try { parent.close(); } catch {} return; }
    if (pinned()) { documentPictureInPicture.window.close(); return; }
    const h = location.hash || '#/today';
    try { IC.coachMic?.on && IC.act.coachNew?.(); await open(h, coach(h)); } catch (e) { IC.toast('Chrome did not open the window on top: ' + e.message); return; }
    if (coach(h)) { IC.store.set('coachOnTop', true); shrink(); }
  };

  /* the button, outside #app so a new page does not remove it */
  const b = document.createElement('button'); b.className = 'ontop-btn'; b.dataset.act = 'onTop';
  const paint = () => {
    const on = framed || pinned();
    b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on));
    b.innerHTML = PIN + `<span>${framed ? 'Unpin' : on ? 'On top' : 'Keep on top'}</span>`;
    b.title = framed ? 'Close this window on top' : on ? 'A page is on top. Press to close it' : 'Keep this page on top of every window, also while you change page or app';
  };
  paint(); document.body.append(b);
})();
