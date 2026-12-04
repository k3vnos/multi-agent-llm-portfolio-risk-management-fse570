import { useEffect } from "react";
import type { Page } from "../state";
import { useRoute } from "../state";

export interface Step { page: Page; date: string; title: string; body: string; pf?: string }

// Simple Mode walkthrough: written for someone with no background in finance, statistics or machine learning.
export const STEPS: Step[] = [
  { page: "home", date: "2019-12-31", title: "1 · What this app is",
    body: "We replay real market data from the past, one day at a time, as if we were watching on that day. Nothing here is live. The screen answers three questions: what is happening, why our warning model did or did not raise an alert, and what evidence supports that." },
  { page: "home", date: "2020-02-24", title: "2 · A real crisis: COVID-19 (Feb 2020)",
    body: "Looking back, our stress labels mark 21 February 2020 as the start of a stress period. Here, at the close of Monday 24 February, the warning model's score is above its alert line, so it raises an alert — and the market mood is judged 'stressed'. Press 'Play forward' to watch the following weeks." },
  { page: "home", date: "2020-02-24", title: "3 · The idea we tested",
    body: "Our idea: when the way investments influence each other starts to rearrange, trouble may be coming. The chart compares our 'relationship-change index' (purple) with the market's standard fear gauge, the VIX (orange). If our idea worked, purple would usually rise first." },
  { page: "relations", date: "2020-02-24", title: "4 · Relationships between investments",
    body: "Each circle is a type of investment; arrows show which ones help explain the others' moves, estimated from two years of past data. By default we show only the 5 biggest changes this week. These are statistical estimates, not proof of cause and effect." },
  { page: "portfolio", date: "2020-03-16", pf: "SPY:60,IEF:40", title: "5 · Your portfolio in the crash",
    body: "An example portfolio: 60% US stocks, 40% government bonds, as of 16 March 2020. Using only prices up to that day, it shows how much it swung, its worst fall, which holding carried the risk (stocks did; bonds offset part of it) and which relationships around your holdings changed. An exploratory extra, not advice." },
  { page: "explain", date: "2020-03-16", pf: "SPY:60,IEF:40", title: "6 · Ask the AI agents",
    body: "Press '▶ Ask the agents'. Three AI agents — relationships, economic indicators, news — run on this computer and read only what was known that day, plus your portfolio; a fourth combines them. Every statement is checked against the numbers: you see what passed (✓), what was rejected (✗) and who had no data. It explains the past; it never changes the alert." },
  { page: "findings", date: "2020-03-16", title: "7 · What we found",
    body: "Tested honestly on 21 stress episodes (2014–2026), our indicator did not give earlier or better warnings than the standard fear gauge, and adding it to standard data did not help. That negative result is the main finding." },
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
