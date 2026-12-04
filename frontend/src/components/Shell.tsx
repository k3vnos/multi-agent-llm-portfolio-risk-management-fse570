import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { refresh, setSource, SOURCE, type LiveStatus, type Meta, type Series, type Source } from "../api";
import { longDate } from "../format";
import { PAGES, type Page, useRoute } from "../state";

interface DataCtx { meta: Meta; series: Series }
const Data = createContext<DataCtx | null>(null);
export const DataProvider = ({ value, children }: { value: DataCtx; children: ReactNode }) => <Data.Provider value={value}>{children}</Data.Provider>;
export function useData(): DataCtx {
  const d = useContext(Data);
  if (!d) throw new Error("useData outside DataProvider");
  return d;
}

const TITLES: Record<Page, string> = {
  home: "Briefing", relations: "Relationships", portfolio: "My portfolio", explain: "AI agents", findings: "What we found",
};

export function Logo() {
  return (
    <svg width="26" height="26" viewBox="0 0 26 26" aria-hidden>
      <line x1="6" y1="7" x2="19" y2="9" stroke="#3a4352" strokeWidth="1.4" /><line x1="6" y1="7" x2="11" y2="19" stroke="#3a4352" strokeWidth="1.4" />
      <line x1="19" y1="9" x2="11" y2="19" stroke="#9085e9" strokeWidth="1.6" />
      <circle cx="6" cy="7" r="3" fill="#9085e9" /><circle cx="19" cy="9" r="3" fill="#d95926" /><circle cx="11" cy="19" r="3" fill="#199e70" />
    </svg>
  );
}

export function Header({ onTour }: { onTour: () => void }) {
  const { page, go, date } = useRoute();
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/95 backdrop-blur">
      <div className="mx-auto flex max-w-[1400px] flex-wrap items-center gap-x-6 gap-y-2 px-5 py-2.5">
        <button type="button" onClick={() => go("home")} className="flex items-center gap-2.5 text-left">
          <Logo />
          <div>
            <div className="text-[15px] font-semibold leading-tight text-ink">Structural Instability Monitor</div>
            <div className="text-[11px] text-muted">Directed-dependence risk research · FSE 570 capstone</div>
          </div>
        </button>
        <SourceSwitch />
        <nav className="flex flex-wrap gap-1" aria-label="Main">
          {PAGES.map((p) => (
            <button key={p} type="button" onClick={() => go(p)} aria-current={page === p ? "page" : undefined}
              className={`rounded-md px-3 py-1.5 text-[15px] transition-colors ${page === p ? "bg-accent/20 text-ink" : "text-muted hover:bg-panel2 hover:text-ink"}`}>

              {TITLES[p]}
            </button>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-3">
          <span className="text-xs text-muted">Viewing <span className="font-mono text-ink">{longDate(date)}</span></span>
          <button type="button" onClick={onTour} className="rounded-md bg-accent px-3 py-1.5 text-xs font-medium text-[#0b0f14] hover:bg-[#a59cf0]">
            ▶ Guided demo
          </button>
        </div>
      </div>
    </header>
  );
}

/** Live (newest refreshed data) or Demo (the locked research run); the choice reloads the app. */
function SourceSwitch() {
  const { meta } = useData();
  const fallback = SOURCE === "live" && meta.source === "demo";
  const btn = (s: Source, label: string) => (
    <button type="button" onClick={() => s !== SOURCE && setSource(s)} aria-pressed={SOURCE === s}
      className={`px-2.5 py-1 text-[12px] font-semibold ${SOURCE === s ? (s === "live" ? "bg-good/20 text-good" : "bg-warn/20 text-warn") : "text-muted hover:text-ink"}`}>
      {label}</button>
  );
  return (
    <div className="flex items-center gap-2" data-testid="source-switch">
      <div className="inline-flex overflow-hidden rounded-md border border-line">{btn("live", "● Live")}{btn("demo", "Demo")}</div>
      <span className="text-[11px] text-muted" data-testid="source-note">
        {meta.source === "live" ? <>Data to the close of {longDate(meta.end)}</>
          : fallback ? <span className="text-warn">No live data yet, showing the demo run</span>
          : <>Locked research run · data to {longDate(meta.end)}</>}
      </span>
      {SOURCE === "live" && <RefreshButton />}
    </div>
  );
}

const STEP_LABEL: Record<string, string> = {
  starting: "starting", download: "downloading prices and FRED data", releases: "downloading FRED release dates",
  pipeline: "re-running the models (about 15 min)", publish: "publishing",
};

function RefreshButton() {
  const [st, setSt] = useState<LiveStatus | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const sawRunning = useRef(false);
  useEffect(() => {
    let alive = true;
    let t = 0;
    const tick = () => refresh.status().then((s) => {
      if (!alive) return;
      setSt(s);
      if (s.job.state === "running") { sawRunning.current = true; t = window.setTimeout(tick, 5000); }
      else if (sawRunning.current && s.job.state === "done") window.location.reload();     // new data is ready
    }).catch(() => { /* status is optional */ });
    tick();
    return () => { alive = false; window.clearTimeout(t); };
  }, [nonce]);
  const job = st?.job;
  const start = () => { setErr(null); refresh.start().then(() => setNonce((n) => n + 1)).catch((e: Error) => setErr(e.message)); };
  const cls = "rounded-md border border-line px-2 py-0.5 text-[11px] text-muted hover:border-accent hover:text-ink";
  if (job?.state === "running") {
    return <span className="inline-flex items-center gap-1.5 text-[11px] text-accent" data-testid="refresh-state">
      <span className="h-3 w-3 animate-spin rounded-full border-2 border-dim border-t-accent" />Refreshing · {STEP_LABEL[job.step || "starting"] || job.step}</span>;
  }
  return (
    <span className="inline-flex items-center gap-2 text-[11px]">
      <button type="button" onClick={start} className={cls} data-testid="refresh-button"
        title="Download the newest daily data and re-run the models with the locked settings (about 15–20 minutes). Also runs by itself every weekday morning.">
        ⟳ Refresh</button>
      {err && <span className="max-w-[260px] text-warn" data-testid="refresh-error">{err}</span>}
      {!err && job?.state === "failed" && <span className="text-warn" title={job.error}>last refresh failed</span>}
    </span>
  );
}

export function Footer() {
  return (
    <footer className="mx-auto max-w-[1400px] px-5 pb-10 pt-4 text-[11.5px] leading-relaxed text-dim">
      <span className="text-muted">About the data.</span> Live mode re-runs the research pipeline, with its locked
      settings, on the newest daily data: prices from Yahoo Finance and macro series from FRED/ALFRED, each used only
      once it was published. It updates once a day after the market close. Demo mode shows the locked research run.
      News headlines come from the public FNSPID dataset, which ends in June 2020. Nothing here is a forecast or investment advice. Graph
      arrows are estimated directed statistical dependence, not proven causal effects. This is a monitoring tool, not a
      trading signal; in our evaluation the instability measures did not outperform the VIX.
    </footer>
  );
}
