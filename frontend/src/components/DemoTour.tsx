import { useEffect } from "react";
import type { Page } from "../state";
import { useRoute } from "../state";

export interface Step { page: Page; date: string; title: string; body: string; pf?: string }

// One walkthrough of the five pages, written for someone with no background in finance, statistics or machine learning.
export const STEPS: Step[] = [
  { page: "home", date: "2019-12-31", title: "1 · Briefing: what this app is",
    body: "The Briefing shows the market as known at one day's close. In Live mode it opens on the latest close; you can also step back through past days, as if watching on that day (here, the end of 2019). This is a monitoring tool, not a trading signal. The cards answer what was happening, why the warning model did or did not alert, and what evidence supports it. The chart compares our relationship-change index (purple) with the VIX fear gauge (orange)." },
  { page: "home", date: "2020-02-24", title: "2 · A real crisis: COVID-19 (Feb 2020)",
    body: "At the close of Monday 24 February 2020 the warning model's score is above its alert line, so it raises an alert. Press 'Show what happened next' to see the following three months — clearly marked as hindsight, because none of it was known that day." },
  { page: "relations", date: "2020-02-24", title: "3 · Relationships between investments",
    body: "Each circle is a type of investment; an arrow means moves in one help explain same-day moves in the other, estimated from the previous two years. 'Biggest changes' shows the 5 links that changed most this week; 'All current links' shows the whole network. Arrows show estimated dependence, not proven cause." },
  { page: "portfolio", date: "2020-03-16", pf: "SPY:60,IEF:40", title: "4 · My portfolio (exploratory)",
    body: "An example portfolio: 60% US stocks, 40% government bonds, on 16 March 2020. Using only prices up to that day it shows how much it swung, its bad-day loss (VaR 95%), its worst fall, which holding carried the risk (stocks did; bonds offset part of it) and which network links around the holdings changed. Not advice." },
  { page: "explain", date: "2020-03-16", pf: "SPY:60,IEF:40", title: "5 · AI agents",
    body: "The main output is a rule-based briefing: every sentence comes from fixed rules over that day's numbers. Optionally, three AI agents running on this computer label the same facts, and a validator checks each label against the numbers (✓ or ✗). We show only the labels, never AI-written text." },
  { page: "findings", date: "2020-03-16", title: "6 · What we found",
    body: "Tested on every stress onset from 2014 to 2026, using only information available at the time, our new signal did not beat the VIX, and adding it to standard market data did not help. That negative result is the main finding." },
];

export function DemoTour({ step, setStep, onClose }: { step: number; setStep: (n: number) => void; onClose: () => void }) {
  const { go } = useRoute();
  const s = STEPS[step];
  useEffect(() => { go(s.page, { date: s.date, alert: null, ...(s.pf ? { pf: s.pf } : {}) }); }, [step]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <aside role="dialog" aria-label="Guided demo" data-testid="tour"
      className={`fixed bottom-5 right-5 z-50 rounded-xl border border-accent/60 bg-panel2/95 p-4 shadow-2xl backdrop-blur w-[460px]`}>
      <div className="flex items-center justify-between text-[10.5px] uppercase tracking-[0.14em] text-accent">
        <span>Guided demo · step {step + 1} of {STEPS.length}</span>
        <button type="button" onClick={onClose} className="text-muted hover:text-ink" aria-label="Close demo">✕</button>
      </div>
      <h3 className={`mt-1.5 font-semibold text-ink text-[19px]`}>{s.title}</h3>
      <p className={`mt-1.5 leading-relaxed text-[16px] text-ink/90`}>{s.body}</p>
      <div className="mt-3 flex items-center justify-between">
        <div className="flex gap-1">{STEPS.map((_, i) => <span key={i} className={`h-1.5 w-5 rounded-full ${i <= step ? "bg-accent" : "bg-line"}`} />)}</div>
        <div className="flex gap-2">
          <button type="button" disabled={step === 0} onClick={() => setStep(step - 1)} className="rounded-md border border-line px-3 py-1 text-xs text-muted disabled:opacity-40">Back</button>
          {step < STEPS.length - 1
            ? <button type="button" onClick={() => setStep(step + 1)} className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-[#0b0f14]">Next</button>
            : <button type="button" onClick={onClose} className="rounded-md bg-accent px-3 py-1 text-xs font-medium text-[#0b0f14]">Finish</button>}
        </div>
      </div>
    </aside>
  );
}
