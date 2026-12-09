import { useMemo } from "react";
import { CartesianGrid, ComposedChart, Line, ReferenceArea, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { Series } from "../api";
import { fmt, longDate, ordinal } from "../format";

export const C = { sii: "#9085e9", vix: "#d95926", nfci: "#199e70", grid: "#1f2733", axis: "#5d6673", ink: "#e6e8eb",
                   muted: "#a3acb9", stress: "rgba(208,59,59,0.13)", hindsight: "rgba(250,178,25,0.08)" };

export type Range = "6M" | "1Y" | "3Y" | "5Y" | "Max";
const DAYS: Record<Range, number> = { "6M": 126, "1Y": 252, "3Y": 756, "5Y": 1260, Max: 1e9 };

interface Row {
  date: string; sii_pct: number | null; vix_pct: number | null; nfci_pct: number | null; sii: number | null;
  vix: number | null; nfci: number | null; score: number | null; thr: number | null; p: number | null;
  alert: number | null; future: boolean; retro: number | null;
}

/** Rows for [date - range, date] (point-in-time); with `hindsight`, also the 63 sessions after the replay date. */
export function window(s: Series, date: string, range: Range, hindsight = false): Row[] {
  let end = s.dates.findIndex((d) => d > date);
  end = end === -1 ? s.dates.length - 1 : end - 1;
  const start = Math.max(0, end - DAYS[range] + 1);
  const last = hindsight ? Math.min(s.dates.length - 1, end + 63) : end;
  const out: Row[] = [];
  for (let i = start; i <= last; i++) {
    out.push({ date: s.dates[i], sii_pct: s.sii_pct[i], vix_pct: s.vix_pct[i], nfci_pct: s.nfci_pct[i], sii: s.sii[i],
               vix: s.vix[i], nfci: s.nfci[i], score: s.model_score[i], thr: s.model_threshold[i],
               p: s.regime_p_stress[i], alert: s.model_alert[i] ? 103 : null, future: i > end,
               retro: s.retrospective_stress[i] });
  }
  return out;
}

/** Contiguous runs where `pred` holds, as [startDate, endDate] pairs. */
export function runs(rows: Row[], pred: (r: Row) => boolean): [string, string][] {
  const out: [string, string][] = [];
  let s: string | null = null, prev = "";
  for (const r of rows) {
    if (pred(r)) { if (!s) s = r.date; prev = r.date; } else if (s) { out.push([s, prev]); s = null; }
  }
  if (s) out.push([s, prev]);
  return out;
}

/** Month-start ticks (first trading day of each month), thinned to at most ~12 labels. */
export function monthTicks(dates: string[]): string[] {
  const firsts = dates.filter((d, i) => i === 0 || d.slice(0, 7) !== dates[i - 1].slice(0, 7)).slice(1);
  const step = [1, 2, 3, 6, 12, 24].find((k) => firsts.length / k <= 12) ?? 24;
  return firsts.filter((d) => (Number(d.slice(5, 7)) - 1) % step === 0);
}

const tick = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString("en-US", { month: "short", year: "2-digit", timeZone: "UTC" });

function StressTooltip({ active, payload }: { active?: boolean; payload?: { payload: Row }[] }) {
  if (!active || !payload?.length) return null;
  const r = payload[0].payload;
  return (
    <div className="rounded-lg border border-line bg-panel2/95 p-3 text-xs shadow-xl">
      <div className="mb-1.5 font-medium text-ink">{longDate(r.date)}{r.future && <span className="ml-2 text-warn">hindsight (after selected date)</span>}</div>
      <TipRow color={C.sii} label="SII" value={`${fmt(r.sii, 2)} · ${ordinal(r.sii_pct)} pct`} />
      <TipRow color={C.vix} label="VIX" value={`${fmt(r.vix, 1)} · ${ordinal(r.vix_pct)} pct`} />
      <TipRow color={C.nfci} label="NFCI" value={`${fmt(r.nfci, 2)} · ${ordinal(r.nfci_pct)} pct`} dashed />
      <div className="mt-1.5 border-t border-line pt-1.5 text-muted">
        Model score {fmt(r.score, 3)} / threshold {fmt(r.thr, 3)}{r.alert ? <span className="ml-1 text-[#ff8a8a]">▲ alert</span> : null}
        <br />Stressed-regime probability (as known then): {r.p === null ? "—" : `${Math.round(r.p * 100)}%`}
      </div>
    </div>
  );
}

function TipRow({ color, label, value, dashed = false }: { color: string; label: string; value: string; dashed?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-6 py-0.5">
      <span className="flex items-center gap-1.5 text-muted">
        <svg width="14" height="4" aria-hidden><line x1="0" y1="2" x2="14" y2="2" stroke={color} strokeWidth="2" strokeDasharray={dashed ? "3 2" : undefined} /></svg>
        {label}
      </span>
      <span className="font-mono text-ink">{value}</span>
    </div>
  );
}

export function StressChart({ series, date, range, hindsight = false, height = 300, onPick, simple = false }: {
  series: Series; date: string; range: Range; hindsight?: boolean; height?: number; onPick?: (d: string) => void;
  /** Simple Mode: two lines (fear gauge, relationship-change index), larger axis text. */
  simple?: boolean;
}) {
  const rows = useMemo(() => window(series, date, range, hindsight), [series, date, range, hindsight]);
  const regime = useMemo(() => runs(rows, (r) => !r.future && (r.p ?? 0) > 0.5), [rows]);
  const retro = useMemo(() => (hindsight ? runs(rows, (r) => r.retro === 1) : []), [rows, hindsight]);
  if (!rows.length) return null;
  const replayEnd = rows.filter((r) => !r.future).at(-1)?.date;
  return (
    <div style={{ height }} data-testid="stress-chart">
      <ResponsiveContainer width="100%" height="100%">
        <ComposedChart data={rows} margin={{ top: 12, right: 12, bottom: 0, left: -12 }}
          onClick={(e) => { if (onPick && e?.activeLabel) onPick(String(e.activeLabel)); }}>
          <CartesianGrid stroke={C.grid} vertical={false} />
          {regime.map(([a, b]) => <ReferenceArea key={`r${a}`} x1={a} x2={b} y1={0} y2={106} fill={C.stress} ifOverflow="hidden" />)}
          {retro.map(([a, b]) => <ReferenceArea key={`h${a}`} x1={a} x2={b} y1={0} y2={106} fill={C.hindsight} stroke="rgba(250,178,25,0.35)" strokeDasharray="3 3" ifOverflow="hidden" />)}
          <XAxis dataKey="date" ticks={monthTicks(rows.map((r) => r.date))} tickFormatter={tick} interval={0} stroke={C.axis} tick={{ fill: C.muted, fontSize: simple ? 13 : 11 }} tickLine={false} />
          <YAxis domain={[0, 106]} ticks={[0, 20, 50, 80, 100]} stroke={C.axis} tick={{ fill: C.muted, fontSize: simple ? 13 : 11 }} tickLine={false} axisLine={false} />
          <ReferenceLine y={80} stroke={C.axis} strokeDasharray="2 4" />
          <Tooltip content={<StressTooltip />} cursor={{ stroke: C.muted, strokeWidth: 1 }} />
          {!simple && <Line type="monotone" dataKey="nfci_pct" stroke={C.nfci} strokeWidth={1.8} strokeDasharray="5 3" dot={false} isAnimationActive={false} connectNulls />}
          <Line type="monotone" dataKey="vix_pct" stroke={C.vix} strokeWidth={1.8} dot={false} isAnimationActive={false} connectNulls />
          <Line type="monotone" dataKey="sii_pct" stroke={C.sii} strokeWidth={2.4} dot={false} isAnimationActive={false} connectNulls />
          <Line dataKey="alert" stroke="none" isAnimationActive={false} activeDot={false} legendType="none"
            dot={(p: { cx?: number; cy?: number; index?: number; value?: number | null }) =>
              p.value ? <path key={`a${p.index}`} d={`M${p.cx},${(p.cy ?? 0) - 4} l3.5,6 h-7 z`} fill="#ff6b6b" /> : <g key={`a${p.index}`} />} />
          {replayEnd && <ReferenceLine x={replayEnd} stroke={C.ink} strokeWidth={1.2} label={{ value: "selected date", position: "insideTopRight", fill: C.muted, fontSize: 10 }} />}
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

