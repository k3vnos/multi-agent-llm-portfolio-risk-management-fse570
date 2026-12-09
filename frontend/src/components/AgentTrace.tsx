import type { V4Claim, V4Record, V4Specialist } from "../api";
import { nice } from "../format";

// Result of one live agent run: for each specialist agent, the label it gave each fact and whether the validator
// confirmed it (✓) or rejected it (✗). The fact sentences are written by fixed rules from the numbers, not by the
// model. No model-written text is shown: the synthesis text was faithful in only 1 of 10 hand-checked cases.

export const AGENT_COLOR: Record<string, string> = { graph: "#9085e9", macro: "#d95926", news: "#199e70", synthesis: "#e6e8eb" };
export const AGENT_NAME: Record<string, string> = { graph: "Graph agent", macro: "Macro agent", news: "News agent", synthesis: "Synthesis agent" };
const AGENT_ROLE: Record<string, string> = {
  graph: "estimated relationships between assets", macro: "market & economic indicators, alert status",
  news: "headlines before the 4pm New York close",
};
const UP = new Set(["high", "rose sharply", "rose", "appeared", "strengthened", "above alert line", "largest contributor", "above its weight"]);
const DOWN = new Set(["low", "fell", "fell sharply", "disappeared", "weakened", "below alert line", "below its weight"]);

export function LabelChip({ label }: { label: string }) {
  const c = UP.has(label) ? "border-warn/50 text-warn" : DOWN.has(label) ? "border-neg/50 text-[#8fbaf2]" : "border-line text-muted";
  return <span className={`inline-flex shrink-0 items-center rounded border px-1.5 py-px text-[12px] font-medium ${c}`}>{label}</span>;
}

export function AgentTrace({ rec }: { rec: V4Record }) {
  const ok = rec.specialists.reduce((a, x) => a + x.claims.length, 0);
  const bad = rec.specialists.reduce((a, x) => a + x.rejected.length, 0);
  return (
    <div className="space-y-3" data-testid="agent-trace">
      <p className="text-[15px] text-muted" data-testid="validator-summary">The validator checked every label against the numbers: <b className="text-ink">{ok} confirmed ✓</b>, <b className="text-ink">{bad} rejected ✗</b>.</p>
      <div className="grid gap-3 lg:grid-cols-3">
        {rec.specialists.map((s) => <SpecialistCard key={s.role} s={s} />)}
      </div>
    </div>
  );
}

function SpecialistCard({ s }: { s: V4Specialist }) {
  const color = AGENT_COLOR[s.role];
  return (
    <section className="rounded-xl border bg-panel p-3" style={{ borderColor: `${color}88` }} data-testid={`trace-${s.role}`}>
      <div className="flex items-center gap-2">
        <span className="h-3 w-3 rounded-full" style={{ background: color }} />
        <span className="text-[17px] font-semibold text-ink">{AGENT_NAME[s.role]}</span>
      </div>
      <div className="text-[13px] text-muted">{AGENT_ROLE[s.role]} · given {s.inputs.length} fact{s.inputs.length === 1 ? "" : "s"}</div>
      {s.abstain && (
        <div className="mt-2 rounded-md border border-warn/40 bg-warn/10 p-2 text-[15px] text-warn" data-testid={`abstain-${s.role}`}>
          <b>Abstained.</b> {s.called_model ? (s.model_abstained ? "The model declined to label these facts." : "None of its labels passed the validator.") : nice(s.abstain_reason.replace(/^news: /, ""))}
        </div>
      )}
      <ul className="mt-2 space-y-2 text-[15px]">
        {s.claims.map((c) => <Row key={c.fact_id} c={c} ok />)}
        {s.rejected.map((c, i) => <Row key={`r${i}`} c={c} ok={false} />)}
      </ul>
    </section>
  );
}

/** Validator reasons are fixed templates; this only rewords the common one. */
function plainReason(r: string): string {
  return r.replace(/^label mismatch: model said '([^']+)', the numbers say '([^']+)'$/, "the model said “$1”, but the numbers say “$2”");
}

function Row({ c, ok }: { c: V4Claim; ok: boolean }) {
  return (
    <li data-testid={ok ? "confirmed-claim" : "rejected-claim"} className="flex items-start gap-2">
      <span className={`mt-0.5 ${ok ? "text-good" : "text-crit"}`} aria-label={ok ? "confirmed" : "rejected"}>{ok ? "✓" : "✗"}</span>
      <div className="min-w-0">
        <LabelChip label={c.label} />{" "}
        {ok ? <span className="text-ink/90">{nice(c.text || "")}</span>
          : <span className="text-muted">rejected by the validator — {(c.reasons || []).map(plainReason).join("; ")}</span>}
      </div>
    </li>
  );
}
