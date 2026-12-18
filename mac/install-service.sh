#!/bin/bash
# Optional, macOS: keeps the app always on (starts at login, restarts if it stops) and adds an «Interview Companion» app
# that opens it in its own Chrome window. Run from anywhere: bash mac/install-service.sh   ·   remove: bash mac/install-service.sh --remove
set -e
APP_DIR="$(cd "$(dirname "$0")/.." && pwd)"
LABEL="com.interview-companion.app"
PLIST="$HOME/Library/LaunchAgents/$LABEL.plist"
LOG="$HOME/Library/Logs/interview-companion.log"
PORT="${PORT:-5180}"
HOST="${HOST:-127.0.0.1}"   # 0.0.0.0 only if you want phone access on your home Wi-Fi (see README)
DOCK="$HOME/Applications/Interview Companion.app"

if [ "$1" = "--remove" ]; then
  launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
  rm -f "$PLIST"; rm -rf "$DOCK"
  echo "Removed the service and the app. (Drag the icon out of the Dock if it is there.)"; exit 0
fi

NODE="$(command -v node)"; [ -n "$NODE" ] || { echo "node not found in PATH"; exit 1; }
NODE_DIR="$(dirname "$NODE")"
mkdir -p "$HOME/Library/LaunchAgents" "$HOME/Library/Logs"
cat > "$PLIST" <<EOF
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key><string>$LABEL</string>
  <key>ProgramArguments</key>
  <array>
    <string>/bin/zsh</string><string>-c</string>
    <string>export PATH="$NODE_DIR:\$PATH"; cd "$APP_DIR" &amp;&amp; PORT=$PORT HOST=$HOST exec node node_modules/vite/bin/vite.js --strictPort</string>
  </array>
  <key>RunAtLoad</key><true/>
  <key>KeepAlive</key><true/>
  <key>StandardOutPath</key><string>$LOG</string>
  <key>StandardErrorPath</key><string>$LOG</string>
</dict>
</plist>
EOF
launchctl bootout "gui/$(id -u)/$LABEL" 2>/dev/null || true
launchctl bootstrap "gui/$(id -u)" "$PLIST"
echo "Service on: http://127.0.0.1:$PORT  (log: $LOG)"

# a small app that opens the page in its own Chrome window (no address bar)
mkdir -p "$HOME/Applications"
rm -rf "$DOCK"
osacompile -o "$DOCK" -e "do shell script \"open -na 'Google Chrome' --args --app=http://127.0.0.1:$PORT\""
cp "$APP_DIR/mac/InterviewCompanion.icns" "$DOCK/Contents/Resources/applet.icns" 2>/dev/null && codesign --force --deep -s - "$DOCK" 2>/dev/null || true
echo "App: $DOCK (drag it to the Dock)"
