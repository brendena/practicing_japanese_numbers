#!/usr/bin/env bash
# Open the Japanese number listening app in its own Google Chrome window.
# Google Chrome (not Chromium) is needed for the "Google 日本語" voice.
DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
URL="file://$DIR/index.html"

if command -v google-chrome >/dev/null 2>&1; then
  nohup google-chrome --app="$URL" >/dev/null 2>&1 &
elif command -v google-chrome-stable >/dev/null 2>&1; then
  nohup google-chrome-stable --app="$URL" >/dev/null 2>&1 &
elif flatpak info com.google.Chrome >/dev/null 2>&1; then
  nohup flatpak run com.google.Chrome --app="$URL" >/dev/null 2>&1 &
else
  echo "Google Chrome not found; opening in your default browser instead." >&2
  xdg-open "$URL" >/dev/null 2>&1 &
fi
