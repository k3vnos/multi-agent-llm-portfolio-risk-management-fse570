import { api, type MethodRow, type Research as R } from "../../api";
import { Details, SCard, SimpleLoading } from "../../components/simple";
import { Card, ErrorState, Info, Pill } from "../../components/ui";
import { fmt, longDate, methodName } from "../../format";
import { G } from "../../glossary";
import { useAsync } from "../../hooks";
import { findings } from "../../plain";

export default function Findings() {
  const r = useAsync(() => api.research(), []);
  if (r.error) return <ErrorState message={r.error} />;
  if (!r.data) return <SimpleLoading />;
  const f = findings(r.data);
  const rows: [string, MethodRow, string][] = [
    ["VIX level (the standard fear gauge)", f.vix, "#d95926"],
    ["Bayes logit · market controls (VIX-based)", f.controls, "#d95926"],
    ["DCC-GARCH VaR", f.dcc, "#d95926"],
    ["Bayes logit · market controls + instability", f.combined, "#9085e9"],
    ["Structural Instability Index (SII) alone", f.sii, "#9085e9"],
    ["Bayes logit · instability only", f.instOnly, "#9085e9"],
  ];
  return (
    <div className="space-y-5">
      <SCard kicker="What we found" title="Our new signal did not beat the VIX." className="border-crit/40">
        <p className="text-[18px]" data-testid="finding-plain">We asked: <i>do changes in how assets influence each other give an earlier warning of market stress
          than the fear gauge (VIX)?</i> On {f.onsets} stress onsets from {f.span[0].slice(0, 4)} to {f.span[1].slice(0, 4)} — tested with only the
          information available at the time, settings fixed in advance, and scored once — <b>the answer was no</b>.</p>
        <p className="mt-3 text-[14px] text-muted" data-testid="findings-source">These results come from our locked research run (data to {longDate(f.span[1])}) and are
          the same in Live and Demo mode. Live mode re-runs the same models on newer data but is not a new evaluation.</p>
      </SCard>
      <SCard title="How well each signal picked out the days before stress" info={G.rocauc}>
        <p className="mb-4 text-muted">ROC-AUC: 0.5 = no better than a coin flip; 1.0 = perfect; below 0.5 is worse than chance. Thin white lines show the 95% range.
          Orange = standard methods; purple = methods that use our instability signal.</p>
        <div className="space-y-4" data-testid="finding-bars">
          {rows.map(([label, m, color]) => <Bar key={m.method} label={label} m={m} color={color} />)}
          <div className="grid grid-cols-[minmax(0,330px)_1fr_60px] gap-4 text-[13px] text-dim"><span /><div className="flex justify-between"><span>0.3</span><span>0.5 coin flip</span><span>0.7</span><span>0.9</span></div><span /></div>
        </div>
        <table className="mt-6 w-full text-left text-[15px]" data-testid="finding-table">
          <thead><tr className="text-[12px] uppercase tracking-wider text-muted">
            <th className="py-2 font-medium">Method</th><th className="font-medium">ROC-AUC</th><th className="font-medium">95% range <Info text={G.ci} /></th><th className="font-medium">Stress onsets caught</th></tr></thead>
          <tbody>{rows.map(([label, m]) => (
            <tr key={m.method} className="border-t border-line" data-method={m.method}>
              <td className="py-2 pr-3">{label}</td><td className="font-mono">{fmt(m.roc_auc, 3)}</td><td className="font-mono text-muted">{ci(m.roc_ci95)}</td>
              <td className="font-mono">{m.n_detected} of {m.n_onsets}</td>
            </tr>))}
          </tbody>
        </table>
      </SCard>
      <div className="grid gap-5 lg:grid-cols-2">
        <SCard title="What this means">
          <ul className="list-disc space-y-2 pl-6">
            <li>The VIX did at least as well as every version of our signal.</li>
            <li>Using our signal alone was clearly worse than the VIX (difference {f.instVsVix.delta_roc.toFixed(2)}, 95% range {f.instVsVix.roc_ci95[0].toFixed(2)} to {f.instVsVix.roc_ci95[1].toFixed(2)}).</li>
            <li>Adding our signal to the standard market controls changed the score by {f.addInst.delta_roc.toFixed(2)} (range {f.addInst.roc_ci95[0].toFixed(2)} to {f.addInst.roc_ci95[1].toFixed(2)}) — no improvement.</li>
            <li>A negative result is still a result: the project shows how to test such an idea honestly, without hindsight.</li>
          </ul>
        </SCard>
        <SCard title="Limitations">
          <ul className="list-disc space-y-2 pl-6">
            <li>Only {f.onsets} stress onsets in the test period, so the uncertainty ranges are wide.</li>
            <li>Stress periods are defined afterwards from S&amp;P 500 price swings.</li>
            <li>This is a monitoring tool, not a trading signal; news data ends in June 2020.</li>
            <li>The relationships are statistical estimates of dependence, not proven cause and effect.</li>
          </ul>
        </SCard>
      </div>
      <Details label="Full results (all 14 methods, paired comparisons, banking stress, leakage audit)" testid="full-results">
        <div className="space-y-4">
          <TrackRecord rows={r.data.primary.data.methods} span={r.data.primary.data.span} />
          <div className="grid gap-4 lg:grid-cols-2"><Differences d={r.data} /><Exploratory d={r.data} /></div>
          <Integrity d={r.data} />
        </div>
      </Details>
    </div>
  );
}

function Bar({ label, m, color }: { label: string; m: MethodRow; color: string }) {
  const x = (v: number) => `${((v - 0.3) / 0.6) * 100}%`;
  const v = m.roc_auc ?? 0;
  return (
    <div className="grid grid-cols-[minmax(0,330px)_1fr_60px] items-center gap-4" data-method={m.method}>
      <span className="text-[16px]">{label}</span>
      <div className="relative h-7 rounded bg-panel2">
        <div className="absolute inset-y-0 border-l border-dashed border-dim" style={{ left: x(0.5) }} />
        <div className="absolute inset-y-1 left-0 rounded" style={{ width: x(v), background: color, opacity: 0.85 }} />
        {m.roc_ci95 && <div className="absolute top-1/2 h-[2px] -translate-y-1/2 bg-ink" style={{ left: x(m.roc_ci95[0]), width: `calc(${x(m.roc_ci95[1])} - ${x(m.roc_ci95[0])})` }} />}
      </div>
      <span className="text-right font-mono text-[17px]">{v.toFixed(2)}</span>
    </div>
  );
}

const ci = (c: [number, number] | null, d = 3) => (c ? `[${c[0].toFixed(d)}, ${c[1].toFixed(d)}]` : "—");
const isGraph = (m: string) => m.includes("instability") || m === "inst_composite" || m.includes("granger") || m.includes("combined");

function TrackRecord({ rows, span }: { rows: MethodRow[]; span: [string, string] }) {
  const sorted = [...rows].sort((a, b) => (b.roc_auc ?? 0) - (a.roc_auc ?? 0));
  return (
    <Card title="Track record against baselines" subtitle={`out-of-sample ${span[0]} → ${span[1]} · alert rule: ≤4 false alarms/yr and ≤10% of calm days on validation data`}
      info="Every number is read from the saved metrics and confidence-interval files of the run shown below. Highlighted rows use the graph-instability measures.">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[900px] text-left text-xs" data-testid="track-record">
          <thead><tr className="text-[10.5px] uppercase tracking-wider text-dim">
            <th className="py-2 font-medium">Signal</th><th className="font-medium">ROC-AUC <Info text={G.rocauc} /></th><th className="font-medium">95% CI <Info text={G.ci} /></th>
            <th className="font-medium">PR-AUC <Info text={G.prauc} /></th><th className="font-medium">Onsets detected</th><th className="font-medium">Precision</th>
            <th className="font-medium">False alarms / yr</th><th className="font-medium">Median lead (days)</th></tr></thead>
          <tbody>
            {sorted.map((m) => (
              <tr key={m.method} className={`border-t border-line ${isGraph(m.method) ? "bg-accent/[0.06]" : ""}`} data-method={m.method}>
                <td className="py-2 pr-3 text-ink">{methodName(m.method)}{m.method === "vix" && <> <Pill tone="good">benchmark</Pill></>}</td>
                <td className="font-mono text-ink">{fmt(m.roc_auc, 3)}</td><td className="font-mono text-muted">{ci(m.roc_ci95)}</td>
                <td className="font-mono text-muted">{fmt(m.pr_auc, 3)} <span className="text-dim">/ base {fmt(m.base_rate, 3)}</span></td>
                <td className="font-mono text-muted">{m.n_detected}/{m.n_onsets} <span className="text-dim">{ci(m.recall_ci95, 2)}</span></td>
                <td className="font-mono text-muted">{fmt(m.precision, 2)}</td><td className="font-mono text-muted">{fmt(m.false_alarms_per_year, 2)}</td>
                <td className="font-mono text-muted">{fmt(m.median_lead, 1)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function Differences({ d }: { d: R }) {
  const keys = ["bayes_logit:instability - vix", "inst_composite - vix", "dcc_var - vix", "bayes_logit:controls - vix",
                "bayes_logit:combined - bayes_logit:controls", "gbm:combined - gbm:controls"];
  const rows = keys.map((k) => d.primary.data.differences.find((x) => x.comparison === k)).filter(Boolean) as R["primary"]["data"]["differences"];
  const name = (c: string) => c.split(" - ").map((m) => methodName(m).replace(" (baseline)", "")).join("  minus  ");
  return (
    <Card title="Paired comparisons" subtitle="difference in ROC-AUC, 95% CI" info="A difference is called significant only if its 95% interval excludes zero.">
      <ul className="space-y-2 text-xs" data-testid="differences">
        {rows.map((x) => (
          <li key={x.comparison} className="rounded-md border border-line bg-panel2 px-3 py-2">
            <div className="text-muted">{name(x.comparison)}</div>
            <div className="mt-0.5 flex items-center justify-between"><span className="font-mono text-ink">{x.delta_roc >= 0 ? "+" : ""}{x.delta_roc.toFixed(3)} {ci(x.roc_ci95)}</span>
              {x.excludes_zero ? <Pill tone={x.delta_roc < 0 ? "crit" : "good"}>{x.delta_roc < 0 ? "significantly worse" : "significantly better"}</Pill> : <Pill>not distinguishable from 0</Pill>}</div>
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Exploratory({ d }: { d: R }) {
  const rows = [...d.exploratory.data.methods].sort((a, b) => (b.roc_auc ?? 0) - (a.roc_auc ?? 0)).slice(0, 8);
  return (
    <Card title="Exploratory: regional-banking stress (KRE volatility)" right={<Pill tone="accent">exploratory</Pill>}
      info="A separately defined target, never used for model selection. Under it, 9 March 2023 (the SVB week) is a stress onset; under the primary SPY target it is not.">
      <table className="w-full text-left text-xs" data-testid="exploratory">
        <thead><tr className="text-[10.5px] uppercase tracking-wider text-dim"><th className="py-1.5 font-medium">Signal</th><th className="font-medium">ROC-AUC</th><th className="font-medium">95% CI</th><th className="font-medium">Detected</th></tr></thead>
        <tbody>{rows.map((m) => <tr key={m.method} className="border-t border-line"><td className="py-1.5 text-ink">{methodName(m.method)}</td><td className="font-mono">{fmt(m.roc_auc, 3)}</td><td className="font-mono text-muted">{ci(m.roc_ci95)}</td><td className="font-mono text-muted">{m.n_detected}/{m.n_onsets}</td></tr>)}</tbody>
      </table>
      <p className="mt-2 text-xs text-muted">Same conclusion: instability measures do not beat VIX or the control model. Before the SVB onset only the DCC correlation baseline was alerting — a single event, anecdotal.</p>
    </Card>
  );
}

function Integrity({ d }: { d: R }) {
  const audit = d.primary.data.audit;
  return (
    <Card title="Leakage audit, reproducibility and provenance" info="These checks recompute timing properties from raw data for the run shown.">
      <div className="grid gap-4 lg:grid-cols-[1.4fr_1fr]">
        <ul className="space-y-1.5 text-xs" data-testid="audit">
          {audit.map((c) => (
            <li key={c.check} className="flex items-start justify-between gap-3 border-b border-line pb-1.5"><span className="text-muted">{c.check}</span>
              <span className={`whitespace-nowrap font-mono ${c.passed ? "text-[#5bd65b]" : "text-[#ff8a8a]"}`}>{c.passed ? "✓ pass" : "✗ fail"} · {c.n_violations}/{c.n_checked.toLocaleString()}</span></li>
          ))}
        </ul>
        <div className="space-y-2 text-xs text-muted">
          <div data-testid="reproducibility">Reproducibility: {d.reproducibility.status === "bit-identical"
            ? <span className="text-[#5bd65b]">bit-identical to an independent re-run ({d.reproducibility.twin_run_id}), checked file by file</span>
            : d.reproducibility.status === "not checked" ? "reproducible from the same data snapshot"
              : <span className="text-[#ff8a8a]">the re-run ({d.reproducibility.twin_run_id}) differs</span>}</div>
          <div>Run shown: <span className="font-mono text-ink">{d.primary.meta.run_id}</span></div>
          <div>Code version: <span className="font-mono text-ink">{d.primary.meta.git_sha.slice(0, 10)}</span></div>
          <div>Exploratory run: <span className="font-mono text-ink">{d.exploratory.meta.run_id}</span></div>
          <div>Truth labels: {d.primary.data.truth}</div>
        </div>
      </div>
    </Card>
  );
}
