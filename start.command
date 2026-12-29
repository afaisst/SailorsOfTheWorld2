#!/bin/sh
# Double-click to play (Mac, Linux): alone at this computer, or with others on the same WiFi.
# Close the window to stop, if this window started the game. The map maker is at http://localhost:8020/map.html
cd "$(dirname "$0")" || exit 1
PORT="${PORT:-8020}"
GAME="http://localhost:$PORT/"
if curl -s -m 3 "${GAME}mp/info" | grep -q sailors2; then # already running: leave it alone and only open the game
  echo "The game is already running. Opening $GAME"
  open "$GAME" 2>/dev/null || xdg-open "$GAME" 2>/dev/null || echo "Open $GAME in your browser."; exit 0
fi
if curl -s -m 3 "$GAME" | grep -q "Sailors of the World 2"; then # started in an older way, without WiFi
  echo "An older copy of the game's server is still running on port $PORT. Close its window and start again to find your saved games."
fi
if command -v caffeinate >/dev/null 2>&1; then exec caffeinate -i perl multiplayer/host.pl "$@"; fi # (keeps the Mac awake meanwhile)
exec perl multiplayer/host.pl "$@"
