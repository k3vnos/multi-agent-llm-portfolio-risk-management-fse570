#!/usr/bin/env bash
# Structural Instability Monitor — one-command local launcher (localhost only, read-only, free).
#   ./run.sh start     build the UI if needed, start the server, open the browser
#   ./run.sh stop      stop the server
#   ./run.sh restart   stop + start (use after a reboot or code change)
#   ./run.sh status    is it running? which URL?
#   ./run.sh open      open the app in the default browser
#   ./run.sh rebuild   force a fresh UI build, then restart
#   ./run.sh test      backend tests + frontend unit tests (+ browser tests if the server is running)
#   ./run.sh refresh   Live mode: download the newest data and re-run the models (about 15–20 min, after the close)
#   ./run.sh schedule  refresh automatically every weekday at 18:00 local time (macOS launchd); unschedule = undo
# "Ask the agents" needs the local Ollama server (free, on this Mac). If Ollama is installed but not running, start
# launches it on 127.0.0.1 and stop shuts it down again; an Ollama you started yourself is left alone. Without
# Ollama the app still works and shows the rule-based briefing.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
HOST=127.0.0.1
PORT="${PORT:-8000}"
URL="http://$HOST:$PORT/"
PIDFILE="$ROOT/outputs/logs/app.pid"
LOG="$ROOT/outputs/logs/app.log"
OLLAMA_PIDFILE="$ROOT/outputs/logs/ollama.pid"
PY="$ROOT/.venv/bin/python"
JOB=local.fse570.live-refresh
PLIST="$HOME/Library/LaunchAgents/$JOB.plist"

say() { printf '\033[1;35m▸\033[0m %s\n' "$*"; }
die() { printf '\033[1;31m✗ %s\033[0m\n' "$*" >&2; exit 1; }

running() { [[ -f "$PIDFILE" ]] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; }
# PIDs of THIS app's server only (matched by its exact module path), e.g. an orphan left by a crash or sleep.
ours() { pgrep -f "uvicorn riskcausal_api.main:app --host $HOST --port $PORT" || true; }

check() {
  [[ -x "$PY" ]] || die "Python environment missing. Run: make install"
  command -v npm >/dev/null || die "Node.js/npm not found. Install Node 20+ (free), then retry."
  [[ -d "$ROOT/outputs/runs" ]] || die "No saved runs in outputs/runs — the app replays saved results only."
}

build() {
  say "Building the user interface (first time only, ~20 s)…"
  ( cd "$ROOT/frontend" && { [[ -d node_modules ]] || npm install --no-audit --no-fund; } && npm run build ) >>"$LOG" 2>&1 \
    || die "UI build failed — see $LOG"
}

ollama_up() { curl -fsS "http://127.0.0.1:11434/api/version" >/dev/null 2>&1; }

ollama_start() {
  if ollama_up; then say "Local AI model server (Ollama) already running."; return; fi
  if ! command -v ollama >/dev/null; then say "Ollama not installed: live 'Ask the agents' is off; the rule-based briefing is shown."; return; fi
  say "Starting the local AI model server (Ollama, 127.0.0.1 only)…"
  ( OLLAMA_HOST=127.0.0.1:11434 nohup ollama serve </dev/null >>"$ROOT/outputs/logs/ollama_serve.log" 2>&1 &
    echo $! >"$OLLAMA_PIDFILE" ) </dev/null >/dev/null 2>&1
  for _ in $(seq 1 30); do ollama_up && break; sleep 0.5; done
  ollama_up || say "Ollama did not start — see outputs/logs/ollama_serve.log (the app works without it)."
}

ollama_stop() {   # only an Ollama that this script started
  [[ -f "$OLLAMA_PIDFILE" ]] || return 0
  kill "$(cat "$OLLAMA_PIDFILE")" 2>/dev/null && say "Stopped the local AI model server we started." || true
  rm -f "$OLLAMA_PIDFILE"
}

start() {
  check
  [[ "${NO_OLLAMA:-0}" == "1" ]] || ollama_start
  mkdir -p "$(dirname "$LOG")"
  if running; then say "Already running at $URL"; return; fi
  if [[ -n "$(ours)" ]]; then say "Found a leftover server from an earlier session; stopping it."; stop; fi
  if lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1; then
    die "Port $PORT is in use by another program. Stop it, or run: PORT=8010 ./run.sh start"
  fi
  [[ -f "$ROOT/frontend/dist/index.html" ]] || build
  say "Starting the local server on $HOST:$PORT (read-only)…"
  # only the server goes to the background, fully detached from this terminal (no inherited pipes)
  ( cd "$ROOT" || exit 1
    nohup "$PY" -m uvicorn riskcausal_api.main:app --host "$HOST" --port "$PORT" </dev/null >>"$LOG" 2>&1 &
    echo $! >"$PIDFILE" ) </dev/null >/dev/null 2>&1
  for _ in $(seq 1 60); do
    curl -fsS "http://$HOST:$PORT/health" >/dev/null 2>&1 && break
    sleep 0.5
  done
  # macOS framework Python re-launches itself as a child: record the PID that actually holds the port
  local listener; listener="$(lsof -t -nP -iTCP:"$PORT" -sTCP:LISTEN 2>/dev/null | head -1)"
  [[ -n "$listener" ]] || die "Server did not start — see $LOG"
  echo "$listener" >"$PIDFILE"
  curl -fsS "http://$HOST:$PORT/replay/meta" >/dev/null 2>&1 || die "Server started but the replay data did not load — see $LOG"
  say "Ready: $URL"
  [[ "${NO_OPEN:-0}" == "1" ]] || open "$URL" 2>/dev/null || true
}

stop() {
  local pids; pids="$( { [[ -f "$PIDFILE" ]] && cat "$PIDFILE"; ours; } | sort -u | tr '\n' ' ')"
  rm -f "$PIDFILE"
  if [[ -z "${pids// /}" ]]; then say "Not running."; return; fi
  kill $pids 2>/dev/null || true
  for _ in $(seq 1 40); do                      # wait until the port is free
    lsof -nP -iTCP:"$PORT" -sTCP:LISTEN >/dev/null 2>&1 || break; sleep 0.25
  done
  kill -9 $pids 2>/dev/null || true
  say "Stopped."
}

refresh() {
  check
  mkdir -p "$ROOT/outputs/logs"
  say "Refreshing live data: download, then re-run the models with the locked settings (about 15–20 minutes)…"
  ( cd "$ROOT" && "$PY" -m riskcausal_api.refresh 2>&1 | tee -a "$ROOT/outputs/logs/refresh.log" ) \
    && say "Live data refreshed. Reload the app." || die "Refresh failed — see outputs/logs/refresh.log"
}

schedule() {
  mkdir -p "$HOME/Library/LaunchAgents" "$ROOT/outputs/logs"
  local days="" d
  for d in 1 2 3 4 5; do
    days+="<dict><key>Weekday</key><integer>$d</integer><key>Hour</key><integer>18</integer><key>Minute</key><integer>0</integer></dict>"
  done
  cat >"$PLIST" <<PLIST_END
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>$JOB</string>
  <key>ProgramArguments</key><array><string>$PY</string><string>-m</string><string>riskcausal_api.refresh</string></array>
  <key>WorkingDirectory</key><string>$ROOT</string>
  <key>StartCalendarInterval</key><array>$days</array>
  <key>StandardOutPath</key><string>$ROOT/outputs/logs/refresh.log</string>
  <key>StandardErrorPath</key><string>$ROOT/outputs/logs/refresh.log</string>
</dict></plist>
PLIST_END
  launchctl bootout "gui/$(id -u)/$JOB" 2>/dev/null || true
  launchctl bootstrap "gui/$(id -u)" "$PLIST"
  say "Live data will refresh every weekday at 18:00 (after the US close; runs on wake if the Mac was asleep)."
  say "Undo with: ./run.sh unschedule"
}

unschedule() {
  launchctl bootout "gui/$(id -u)/$JOB" 2>/dev/null || true
  rm -f "$PLIST"
  say "Automatic refresh removed."
}

status() {
  if ollama_up; then say "Local AI model server (Ollama): running"; else say "Local AI model server (Ollama): not running (rule-based briefing only)"; fi
  if running; then say "Running (pid $(cat "$PIDFILE")) at $URL"
  elif [[ -n "$(ours)" ]]; then say "A server is running without a pid file (pid $(ours | tr '\n' ' ')). Use ./run.sh restart."
  else say "Not running. Start with: ./run.sh start"; fi
  if [[ -f "$PLIST" ]]; then say "Automatic live refresh: weekdays 18:00"; else say "Automatic live refresh: off (./run.sh schedule)"; fi
}

case "${1:-start}" in
  start) start ;;
  stop) stop; ollama_stop ;;
  restart) stop; start ;;
  status) status ;;
  open) open "$URL" ;;
  rebuild) stop; build; start ;;
  refresh) refresh ;;
  schedule) schedule ;;
  unschedule) unschedule ;;
  test)
    check
    "$ROOT/.venv/bin/pytest" -q
    ( cd "$ROOT/frontend" && npm test --silent )
    if running; then ( cd "$ROOT/frontend" && npx playwright test ); else say "Server not running: skipping browser tests (./run.sh start first)."; fi ;;
  *) echo "usage: ./run.sh {start|stop|restart|status|open|rebuild|test|refresh|schedule|unschedule}"; exit 1 ;;
esac
