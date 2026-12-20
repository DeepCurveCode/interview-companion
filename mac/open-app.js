// The «Interview Companion» icon (macOS): brings back the window that is already open; opens a new one only when there is none.
// Compiled by osacompile -l JavaScript. Another Chrome may be running for automated tests (own --user-data-dir): it is left alone.
const PORT = '5180'
function run() {
  const sh = Object.assign(Application.currentApplication(), { includeStandardAdditions: true })
  const out = sh.doShellScript("ps -axo pid=,command= | grep '/Contents/MacOS/Google Chrome' | grep -vE 'grep|Helper|--user-data-dir|--headless|--remote-debugging' || true")
  for (const line of out.split(/[\r\n]+/)) {
    const pid = parseInt(line, 10); if (!pid) continue
    try { if (bringBack(Application(pid))) return } catch (e) { /* not allowed to ask Chrome, or it is closing: open a window */ }
  }
  sh.doShellScript(`open -na 'Google Chrome' --args --app=http://127.0.0.1:${PORT}`)
}
function bringBack(chrome) {
  for (const w of chrome.windows()) { // front to back: the one used last comes first
    const n = w.tabs().findIndex((t) => [`http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`].some((u) => String(t.url()).startsWith(u)))
    if (n < 0) continue
    if (w.tabs.length > 1) w.activeTabIndex = n + 1
    if (w.minimized()) w.minimized = false
    w.index = 1; chrome.activate(); return true
  }
  return false
}
