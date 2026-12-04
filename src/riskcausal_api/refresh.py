"""Live refresh: download the newest market data and re-run the locked pipeline settings on it.

Same code and settings as the locked run (full profile, m4_selected experiment); only the data are newer:
  1. download   Yahoo Finance + FRED/ALFRED into data/raw/<source>/<today>/   (= riskcausal verify-data)
  2. releases   ALFRED first-release dates for today's snapshot                  (= riskcausal fetch-releases)
  3. pipeline   panel -> rolling graphs -> features -> walk-forward models      (= riskcausal run), ~15 minutes
  4. publish    outputs/runs/live.json names the new run; older live runs and data snapshots are deleted
The locked run (Demo mode) is never touched. Refuses to run while the US market is open: until the close, Yahoo
returns an unfinished bar for today.

    .venv/bin/python -m riskcausal_api.refresh      (used by ./run.sh refresh, the app's button and the nightly job)
"""

from __future__ import annotations

import json
import logging
import os
import shutil
import subprocess
import sys
import time
import traceback
from datetime import UTC, datetime, timedelta
from pathlib import Path

from riskcausal.config import PROJECT_ROOT
from riskcausal_api.store import LIVE_FILE, RUNS_DIR, dashboard_config

log = logging.getLogger(__name__)

LOGS = PROJECT_ROOT / "outputs" / "logs"
STATUS_FILE = LOGS / "refresh.json"
LOG_FILE = LOGS / "refresh.log"
STEPS = ["download", "releases", "pipeline", "publish"]
KEEP = 2                     # live runs and dated data snapshots kept on disk
RETRIES = 3                  # attempts for the FRED first-release download
MARKET_OPEN_MSG = ("The US market is open, so today's prices are not final yet. Refresh after the close "
                   "(4 pm New York time).")


def _now() -> str:
    return datetime.now(UTC).strftime("%Y-%m-%dT%H:%M:%SZ")


def _read(path: Path) -> dict:
    try:
        return json.loads(path.read_text())
    except (OSError, ValueError):
        return {}


def _write(path: Path, data: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_suffix(".tmp")
    tmp.write_text(json.dumps(data, indent=2))
    tmp.replace(path)


def _alive(pid: int | None) -> bool:
    if not pid:
        return False
    try:
        os.kill(pid, 0)
    except OSError:
        return False
    return True


def read_live() -> dict:
    return _read(LIVE_FILE)


def job_status() -> dict:
    st = _read(STATUS_FILE)
    if st.get("state") == "running" and not _alive(st.get("pid")):
        st.update(state="failed", error=f"the refresh stopped unexpectedly (see {LOG_FILE.relative_to(PROJECT_ROOT)})")
    return st


def market_open(now: datetime | None = None) -> bool:
    """True during NYSE trading hours (plus 30 minutes for the closing prices to settle); holidays and early closes
    come from the exchange calendar."""
    import pandas as pd
    import pandas_market_calendars as mcal

    now = pd.Timestamp(now or datetime.now(UTC)).tz_convert("UTC")
    day = now.tz_convert("America/New_York").strftime("%Y-%m-%d")
    s = mcal.get_calendar("NYSE").schedule(start_date=day, end_date=day)
    return not s.empty and s["market_open"].iloc[0] <= now < s["market_close"].iloc[0] + timedelta(minutes=30)


def start() -> dict:
    """Start a refresh in its own process (the server stays responsive). Raises RuntimeError if it cannot start."""
    if job_status().get("state") == "running":
        raise RuntimeError("A refresh is already running.")
    if market_open():
        raise RuntimeError(MARKET_OPEN_MSG)
    LOGS.mkdir(parents=True, exist_ok=True)
    with LOG_FILE.open("a") as out:
        p = subprocess.Popen([sys.executable, "-m", "riskcausal_api.refresh"], cwd=PROJECT_ROOT, stdout=out,
                             stderr=subprocess.STDOUT, start_new_session=True)
    st = {"state": "running", "pid": p.pid, "started_utc": _now(), "step": "starting", "steps": STEPS}
    _write(STATUS_FILE, st)
    return st


def _retire_cache(d: Path) -> None:
    """A second refresh on the same day gets the same graph-cache key but newer data: move the old cache aside (the
    run that uses it keeps working) so the pipeline rebuilds the graphs."""
    new = d.with_name(f"{d.name}_{datetime.now():%H%M%S}")
    d.rename(new)
    for gc in RUNS_DIR.glob("*/graph_cache.json"):
        if _read(gc).get("dir") == str(d):
            _write(gc, {"dir": str(new)})


def _prune(old: list[str], keep: list[str]) -> None:
    """Delete old live runs (never a run listed in configs/dashboard.yaml), graph caches only they used, and dated
    data snapshots older than the newest KEEP."""
    protected = set(dashboard_config()["runs"].values()) | set(keep)
    used = {_read(gc).get("dir") for gc in RUNS_DIR.glob("*/graph_cache.json")
            if gc.parent.name not in old or gc.parent.name in protected}
    for rid in old:
        d = RUNS_DIR / rid
        if rid in protected or not d.is_dir():
            continue
        cache = _read(d / "graph_cache.json").get("dir")
        shutil.rmtree(d)
        if cache and cache not in used and Path(cache).is_dir():
            shutil.rmtree(cache)
        log.info("refresh: deleted old live run %s", rid)
    data = PROJECT_ROOT / "data"
    for parent, pattern in [(data / "raw" / k, "????-??-??") for k in ("yfinance", "fred", "alfred", "fred_releases")] + \
                           [(data / "processed", "full_????-??-??"), (data / "raw", "verification_????-??-??.json")]:
        for p in sorted(parent.glob(pattern))[:-KEEP]:
            shutil.rmtree(p) if p.is_dir() else p.unlink()


def main() -> int:
    from riskcausal.logging_utils import setup_logging

    setup_logging("INFO")
    st = job_status()
    if st.get("state") == "running" and st.get("pid") != os.getpid():
        print("A refresh is already running.", file=sys.stderr)
        return 1
    status = {"state": "running", "pid": os.getpid(), "started_utc": _now(), "step": "starting", "steps": STEPS}

    def step(name: str) -> None:
        status["step"] = name
        _write(STATUS_FILE, status)
        log.info("refresh: %s", name)

    try:
        _write(STATUS_FILE, status)
        if market_open():
            raise RuntimeError(MARKET_OPEN_MSG)
        import pandas as pd

        from riskcausal.cli import fetch_releases
        from riskcausal.config import load_config
        from riskcausal.data.verify import run_verification
        from riskcausal.pipeline import _graph_cache_dir, run_pipeline

        cfg = load_config("full", experiment="m4_selected")
        step("download")
        manifest = PROJECT_ROOT / "DATASET_MANIFEST.md"
        kept = manifest.read_bytes() if manifest.exists() else None
        try:
            report = json.loads(Path(run_verification(cfg)).read_text())
        finally:
            if kept is not None:              # the committed manifest documents the locked run's data; keep it
                manifest.write_bytes(kept)
        bad = [e["ticker"] for e in report["etfs"] if e.get("status") != "ok"] + \
              [f["series_id"] for f in report["fred"] if f.get("status") != "ok"]
        if bad:
            raise RuntimeError("download failed for " + ", ".join(bad))
        step("releases")
        from riskcausal.data.panel import releases_dir

        shutil.rmtree(releases_dir(cfg), ignore_errors=True)       # fresh first-release dates for today's snapshot
        for attempt in range(1, RETRIES + 1):                      # ALFRED sometimes answers 500; each retry
            try:                                                   # fetches only the series still missing
                fetch_releases(profile="full", refresh=False)
                break
            except RuntimeError as e:
                if attempt == RETRIES:
                    raise
                log.warning("refresh: release dates failed (%s); retrying in %d s", e, 60 * attempt)
                time.sleep(60 * attempt)
        step("pipeline")
        if _graph_cache_dir(cfg).exists():
            _retire_cache(_graph_cache_dir(cfg))
        run_dir = Path(run_pipeline(cfg, rebuild_panel=True))
        step("publish")
        end = pd.read_parquet(run_dir / "predictions.parquet", columns=["date"])["date"].max()
        history = [run_dir.name] + [r for r in read_live().get("history", []) if r != run_dir.name]
        _write(LIVE_FILE, {"run_id": run_dir.name, "refreshed_utc": _now(), "data_end": str(end.date()),
                           "history": history[:KEEP]})
        _prune(history[KEEP:], history[:KEEP])
        status.update(state="done", step=None, run_id=run_dir.name, data_end=str(end.date()))
    except Exception as e:  # noqa: BLE001 — reported in the app; the previous live run stays in place
        traceback.print_exc()
        status.update(state="failed", error=f"{type(e).__name__}: {e}"[:500])
    status["finished_utc"] = _now()
    _write(STATUS_FILE, status)
    return 0 if status["state"] == "done" else 1


if __name__ == "__main__":
    sys.exit(main())
