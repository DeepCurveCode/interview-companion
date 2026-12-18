/* Boot: load data, apply settings, render. */
'use strict';
(async () => {
  document.body.classList.toggle('no-blur', !IC.store.get('blur', true));
  try { IC.data = await IC.loadData(); }
  catch (e) { document.getElementById('app').innerHTML = `<div class="page"><div class="empty">${IC.icon('alert')}<b>Could not read the data files</b><span>The service restarts by itself within a few seconds: reload this page. If it does not, run <span class="mono">launchctl kickstart -k gui/$(id -u)/com.interview-companion.app</span> (log: ~/Library/Logs/interview-companion.log).</span></div></div>`; return; }
  IC.render();
  if ('serviceWorker' in navigator && location.protocol.startsWith('http') && location.hostname !== 'localhost' && false) navigator.serviceWorker.register('sw.js'); // PWA: enable in the real app
})();
