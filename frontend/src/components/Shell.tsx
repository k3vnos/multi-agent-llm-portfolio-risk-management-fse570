import { createContext, useContext, type ReactNode } from "react";
import type { Meta, Series } from "../api";
import { longDate } from "../format";
import { G } from "../glossary";
import { PAGES, type Page, useRoute } from "../state";
import { Info } from "./ui";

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
        <span className="inline-flex items-center gap-1.5 rounded-md border border-warn/50 bg-warn/10 px-2 py-0.5 text-[11px] font-medium tracking-wide text-warn">
          HISTORICAL REPLAY <Info text={G.replay} />
        </span>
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

export function Footer() {
  return (
    <footer className="mx-auto max-w-[1400px] px-5 pb-10 pt-4 text-[11.5px] leading-relaxed text-dim">
      <span className="text-muted">About the data.</span> Historical replay of saved, point-in-time research outputs
      (prices from Yahoo Finance, macro series from FRED/ALFRED as published at the time, news headlines from the
      public FNSPID dataset up to June 2020). Nothing is live and nothing here is a forecast or investment advice. Graph
      arrows are estimated directed statistical dependence, not proven causal effects. This is a monitoring tool, not a
      trading signal; in our evaluation the instability measures did not outperform the VIX.
    </footer>
  );
}
