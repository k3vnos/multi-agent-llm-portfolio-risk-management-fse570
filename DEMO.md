# Structural Instability Monitor — running and demonstrating the product

## Start, open, stop
```bash
./run.sh start      # builds the UI on first run (~5 s), starts the local server, opens http://127.0.0.1:8000
./run.sh stop       # stop it
./run.sh restart    # after a reboot, a code change, or if anything looks stuck
./run.sh status     # running? which URL? is the nightly refresh on?
./run.sh open       # open the app in your default browser again
./run.sh test       # backend + frontend unit tests, and browser tests if the server is running
./run.sh refresh    # Live mode: download the newest data and re-run the models (about 20–30 min, after the close)
./run.sh schedule   # refresh automatically every weekday at 18:00; ./run.sh unschedule to remove
```
Shortcuts: `make app`, `make app-stop`, `make app-test`. Everything binds to **127.0.0.1** only. The only network
calls are the data downloads of a refresh (Yahoo Finance, FRED/ALFRED; free, key in `.env`). No paid APIs.

**Live AI agents.** `./run.sh start` also starts the local model server (Ollama, 127.0.0.1:11434) if it is
installed and not running; `./run.sh status` says whether it is up. The button **▶ Ask the agents** (on *AI agents*
and *My portfolio*) runs the agents on Qwen 2.5 7B for the selected date — about 30–70 s on this Mac, with real
progress and a **Cancel** button. Without Ollama (or with `NO_OLLAMA=1 ./run.sh start`) the button is disabled and
the rule-based briefing is shown.

**First time on a new machine:** `make install` (Python environment), and Node.js 20+ installed; `./run.sh start`
installs the UI's npm packages automatically the first time.

## Live and Demo
- **Live** (default): the newest refreshed run, data to the latest US close. The header shows the date and a
  **⟳ Refresh** button. A refresh is refused while the NYSE is open (today's prices are not final) and a failed
  refresh keeps the previous data.
- **Demo**: the locked research run (data to 16 Oct 2026). It never changes, so use it as the fallback when
  presenting.
- *What we found* always reports the locked run in both modes.

Pages: *Briefing · Relationships · My portfolio · AI agents · What we found*. Shortcuts on the Briefing:
COVID-19 crash · Feb 2020, Regional-bank stress · Mar 2023, Tariff shock · Mar 2025, Latest data.

## 4–6 minute demonstration
Click **▶ Guided demo** — six plain-language steps, each on a real page and date:

1. **Briefing** (31 Dec 2019) — what was happening, why the model did or did not alert, what evidence supports it.
2. **COVID-19, 24 Feb 2020** — score above the alert line → alert. *Show what happened next* reveals hindsight,
   clearly marked.
3. **Relationships** — the 5 biggest changes by default, or all current links; click an arrow to read it in words.
4. **My portfolio, 16 Mar 2020** (exploratory) — the *Classic 60/40* example: volatility, bad-day loss (VaR 95%),
   worst fall, which holding carries the risk and the changed links around the holdings, from prices up to that
   close only.
5. **AI agents** — the rule-based briefing, plus optional local-model labels checked by the validator (✓ / ✗).
6. **What we found** — the indicator did not beat the VIX; numbers, uncertainty and limitations.

**Full journey to show live:** *My portfolio* → *Classic 60/40* → *COVID-19 crash* → date 16 Mar 2020 → read the
risk cards → *AI agents* → **▶ Ask the agents** → read the trace. Then switch to **Live** and press *Latest data*.

## Troubleshooting
| symptom | fix |
|---|---|
| `Port 8000 is in use by another program` | another app uses the port: `PORT=8010 ./run.sh start` (then open http://127.0.0.1:8010) |
| `Python environment missing` | `make install` |
| `Node.js/npm not found` | install Node 20+ (free), then `./run.sh start` |
| `UI build failed` | `./run.sh rebuild`; details in `outputs/logs/app.log` |
| blank page or "Could not load this view" | `./run.sh restart`, then reload the browser tab (⌘⇧R) |
| page shows old content after an update | `./run.sh rebuild` |
| "No live data yet" in the header | run `./run.sh refresh` after the US close, or use Demo |
| "last refresh failed" | see `outputs/logs/refresh.log`; press **⟳ Refresh** after the close (FRED sometimes answers 500; the refresh retries) |
| "local model not running" on the agents panel | `ollama serve` (or `./run.sh restart`); check `curl 127.0.0.1:11434/api/version`. The rule-based briefing still shows |
| an agent run takes long or hangs | press **Cancel**; each run stops by itself after 300 s |
| `No saved runs in outputs/runs` | restore `outputs/` (it is not in git) |

Logs: `outputs/logs/app.log`, `outputs/logs/refresh.log`. A refresh never modifies the locked run.
