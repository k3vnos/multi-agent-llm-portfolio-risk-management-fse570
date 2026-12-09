// Typed client for the local API. GET responses are cached; the only writes are starting / cancelling a live
// local-model agent job (`live.run`, `live.cancel`), which never change a score, alert or saved result, and starting
// a data refresh (`refresh.start`).

/** Live = newest refreshed data; Demo = the locked research run. Chosen in the header, remembered in this browser. */
export type Source = "live" | "demo";
const DEFAULT_SOURCE: Source = "live";
function readSource(): Source {
  try { const s = localStorage.getItem("source"); return s === "demo" || s === "live" ? s : DEFAULT_SOURCE; } catch { return DEFAULT_SOURCE; }
}
export const SOURCE: Source = readSource();
export function setSource(s: Source) {
  try { localStorage.setItem("source", s); } catch { /* storage blocked */ }
  window.location.reload();
}
/** Adds ?source= to the requests whose answer depends on Live/Demo (everything except the locked research results). */
function withSource(path: string): string {
  if (!/^\/(replay|portfolio)\//.test(path) || path.startsWith("/replay/research") || path.startsWith("/replay/live")) return path;
  return `${path}${path.includes("?") ? "&" : "?"}source=${SOURCE}`;
}

export type Level = "alert" | "unusual" | "normal";

export interface ReplayEvent {
  id: string; label: string; period: string; replay_start: string; focus: string;
  target: "primary" | "exploratory"; note?: string;
}
export interface Meta {
  mode: string; start: string; end: string; events: ReplayEvent[];
  source: Source; run_id: string; live_available: boolean; refreshed_utc: string | null;
}
export interface RefreshJob { state?: "running" | "done" | "failed"; step?: string | null; steps?: string[]; started_utc?: string;
  finished_utc?: string; error?: string; data_end?: string }
export interface LiveStatus { run_id?: string; refreshed_utc?: string; data_end?: string; job: RefreshJob }
export interface Series {
  dates: string[]; sii: (number | null)[]; sii_pct: (number | null)[]; vix: (number | null)[];
  vix_pct: (number | null)[]; nfci: (number | null)[]; nfci_pct: (number | null)[];
  model_score: (number | null)[]; model_threshold: (number | null)[]; regime_p_stress: (number | null)[];
  model_alert: boolean[]; retrospective_stress: (number | null)[];
}
export interface Snapshot {
  date: string; requested: string;
  status: { level: Level; summary: string; unusual: { indicator: string; percentile: number }[]; rule: string };
  sii: { value: number | null; percentile: number | null };
  regime: { p_stress: number | null; state: "calm" | "stressed" | null; basis: string };
  vix: { value: number | null; percentile: number | null; change_5d: number | null; change_5d_percentile: number | null };
  nfci: { value: number | null; percentile: number | null };
  edge_turnover: { value: number | null; percentile: number | null };
  model: { method: string; score: number | null; threshold: number | null; alert: boolean };
  graph_window_end: string | null;
}
export interface Edge {
  id: string; source: string; target: string; before: number; after: number; change: string; text: string;
  active: boolean; sign: string;
}
export interface Network {
  date: string; window_end: string; previous_window_end: string; edge_threshold: number;
  nodes: { id: string; name: string; group: string; out_degree: number; in_degree: number; changed: number }[];
  edges: Edge[]; n_active: number;
  counts: Record<string, number>; caveat: string;
}
export interface EvidenceItem {
  id: string; kind: string; label: string; available: string; description: string; source_text: string;
  values: Record<string, number>;
}
export interface Claim { text: string; evidence_ids: string[] }
export interface Agents {
  date: string; method: string; cutoff_utc: string;
  agents: {
    graph: { title: string; role: string; evidence: EvidenceItem[] };
    macro: { title: string; role: string; evidence: EvidenceItem[] };
    news: { title: string; role: string; evidence: EvidenceItem[]; unavailable: string[]; abstained: boolean };
  };
  synthesis: { title: string; kind: string; briefing: Claim[] };
}
export interface MethodRow {
  method: string; roc_auc: number | null; roc_ci95: [number, number] | null; pr_auc: number | null;
  pr_ci95: [number, number] | null; base_rate: number | null; n_onsets: number; n_detected: number;
  recall: number | null; recall_ci95: [number, number] | null; precision: number | null;
  precision_ci95: [number, number] | null; false_alarms_per_year: number | null; calm_alert_share: number | null;
  median_lead: number | null;
}
export interface Diff { comparison: string; delta_roc: number; roc_ci95: [number, number]; excludes_zero: boolean; delta_pr: number; pr_ci95: [number, number] }
export interface MetricsResp {
  meta: { run_id: string; git_sha: string; audit_passed: boolean; kind: string; role: string };
  data: { span: [string, string]; alert_rule: string; truth: string; ci_method: string; methods: MethodRow[];
          differences: Diff[]; audit: { check: string; passed: boolean; n_violations: number; n_checked: number }[];
          label_summary: { onsets: string[]; stress_share: number; regime_annualised_vol: number[] } };
}
export interface Research {
  primary: MetricsResp; exploratory: MetricsResp;
  reproducibility: { status: string; twin_run_id?: string; files: Record<string, boolean> };
}

const cache = new Map<string, Promise<unknown>>();

export function get<T>(path: string): Promise<T> {
  path = withSource(path);
  if (!cache.has(path)) {
    const p = fetch(path, { headers: { Accept: "application/json" } }).then(async (r) => {
      if (!r.ok) {
        const body = await r.json().catch(() => ({}));
        throw new Error((body as { detail?: string }).detail || `${r.status} ${r.statusText}`);
      }
      return r.json();
    });
    p.catch(() => cache.delete(path));
    cache.set(path, p);
  }
  return cache.get(path) as Promise<T>;
}

export const api = {
  meta: () => get<Meta>("/replay/meta"),
  series: () => get<Series>("/replay/series"),
  snapshot: (d: string) => get<Snapshot>(`/replay/snapshot/${d}`),
  network: (d: string) => get<Network>(`/replay/network/${d}`),
  agents: (d: string, method?: string) => get<Agents>(`/replay/agents/${d}${method ? `?method=${encodeURIComponent(method)}` : ""}`),
  research: () => get<Research>("/replay/research"),
};

// ---------------------------------------------------------------- live agent runs, My portfolio
export interface Fact {
  id: string; agent: string; kind: string; label: string; allowed: string[]; prompt: string; text: string;
  source: string; available: string; values: Record<string, unknown>;
}
export interface V4Claim {
  fact_id: string; label: string; note: string; source: string | null; kind?: string; text?: string; true_label?: string;
  reasons?: string[]; note_rejected?: { text: string; reasons: string[] };
}
export interface V4Specialist {
  role: "graph" | "macro" | "news"; inputs: Fact[]; claims: V4Claim[]; rejected: V4Claim[]; abstain: boolean;
  model_abstained: boolean; abstain_reason: string; called_model: boolean; prompt?: string; raw_output?: unknown;
  meta?: { wall_secs?: number; eval_count?: number; prompt_eval_count?: number };
}
export interface V4Synthesis {
  role: "synthesis"; called_model: boolean; validated?: boolean; abstain: boolean; abstain_reason?: string;
  inputs: { validated_facts: string[]; abstained: string[] }; fallback_text: string; true_overall: string;
  key_facts?: string[]; overall?: string; text?: string | null; note?: string;
  note_rejected?: { text: string; reasons: string[] }; rejected: { reasons: string[] }[];
  meta?: { wall_secs?: number };
}
export interface V4Record {
  alert_id: string; decision_date: string; cutoff_utc: string; method: string; backend: string;
  model_digest: string | null; prompt_version: string; created_utc: string; secs: number; facts: Fact[];
  coverage_notes: string[]; specialists: V4Specialist[]; synthesis: V4Synthesis; disclaimer: string;
  group?: string; portfolio?: string | null;
}
export interface AgentEvent { type: string; agent?: string; stage?: string; detail?: string; tokens?: number; t: number;
  called_model?: boolean; abstain?: boolean; n_valid?: number; n_rejected?: number; validated?: boolean; secs?: number; status?: string; n_inputs?: number }
export interface Job {
  id: string; date: string; method: string; portfolio: string | null;
  status: "queued" | "running" | "done" | "error" | "cancelled" | "timeout";
  error: string | null; result: V4Record | null; events: AgentEvent[]; elapsed: number; notice: string;
}
export interface AgentStatus { available: boolean; model: string; digest?: string; reason?: string; busy: boolean; notice: string; fallback: string }
export interface Holding { ticker: string; name: string; weight: number; risk_share: number; vol_63d: number; return_21d: number; node: string | null; node_is_proxy: boolean }
export interface PortfolioLink { id: string; source: string; target: string; before: number; after: number; change: string; text: string; holdings: string[]; weight_touched: number }
export interface PortfolioAnalysis {
  date: string; spec: string; label: string; data_through: string; n_sessions: number;
  metrics: { return_21d: number; return_21d_pct: number | null; return_252d: number; vol_63d: number; vol_63d_pct: number | null;
    vol_252d: number; var95_hist: number; max_drawdown_252d: number };
  holdings: Holding[];
  network: { window_end: string; previous_window_end: string; nodes: Record<string, string[]>; not_in_graph: string[];
    links: PortfolioLink[]; n_links: number; weight_on_changed_nodes: number };
  series: { dates: string[]; value: number[]; drawdown: number[] }; definitions: string;
}
export interface Universe { etfs: { ticker: string; name: string; node: string | null; first_date: string }[];
  examples: { id: string; name: string; spec: string; about: string }[]; label: string }

/** Uncached request (live job state and the two approved POST routes). */
async function req<T>(path: string, init?: RequestInit): Promise<T> {
  const r = await fetch(path, { ...init, headers: { Accept: "application/json", "Content-Type": "application/json" } });
  if (!r.ok) {
    const body = await r.json().catch(() => ({}));
    throw new Error((body as { detail?: string }).detail || `${r.status} ${r.statusText}`);
  }
  return r.json() as Promise<T>;
}

export const live = {
  status: () => req<AgentStatus>("/agents/status"),
  run: (date: string, portfolio?: string | null) =>
    req<{ job_id: string }>("/agents/run", { method: "POST", body: JSON.stringify({ date, portfolio: portfolio || null, source: SOURCE }) }),
  job: (id: string) => req<Job>(`/agents/jobs/${id}`),
  cancel: (id: string) => req<unknown>(`/agents/jobs/${id}/cancel`, { method: "POST" }),
  universe: () => get<Universe>("/portfolio/universe"),
  analyze: (spec: string, date: string) =>
    get<PortfolioAnalysis>(`/portfolio/analyze?spec=${encodeURIComponent(spec)}&date=${date}`),
};

export const refresh = {
  status: () => req<LiveStatus>("/replay/live"),
  start: () => req<RefreshJob>("/replay/refresh", { method: "POST" }),
};
