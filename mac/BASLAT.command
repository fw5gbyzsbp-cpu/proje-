#!/bin/bash
# İnşaat ERP — uygulamayı başlatır (kurulumdan sonra). Finder'da çift tıklayın.
cd "$(dirname "$0")/.."
for b in /opt/homebrew/bin/brew /usr/local/bin/brew; do [ -x "$b" ] && eval "$($b shellenv)"; done
export PATH="$(brew --prefix node@22)/bin:$(brew --prefix postgresql@16)/bin:$PATH"
brew services start postgresql@16 >/dev/null 2>&1 || true
for i in $(seq 1 30); do pg_isready -q && break; sleep 1; done
echo "http://localhost:3000 açılıyor… (durdurmak için Ctrl + C)"
(sleep 6 && open "http://localhost:3000") &
npm run dev
