import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import {
  AlertCircle, Archive, ArchiveRestore, CheckCircle2, Cpu, FlaskConical, History, LoaderCircle, Pencil, Plus, Power,
  RefreshCw, Rocket, Server, Sparkles, Trash2, X, XCircle
} from "lucide-react";
import {
  adminActivateModel, adminCreateModel, adminDeleteModel, adminInstallPresets, adminListModels, adminTestModel, adminUpdateModel,
  backboneLabel, fusionLabel, getScanCountsByModel, KNOWN_BACKBONES, membersLabel, metric,
  type AdminModel, type AdminModelList, type EvaluationRow, type FusionMethod, type ModelInput, type ModelTestReport
} from "@eggplant/shared";

const ROLE_LABEL: Record<string, string> = { primary: "Primary thesis method", comparison: "Thesis comparison", other: "Other" };
const CHECK_LABEL: Record<string, string> = {
  health: "Service health", model_info: "Model card", class_order: "Class order", profile: "Bundle profile",
  members: "Backbones match", not_dummy: "Real (non-dummy) bundle", predict: "Test prediction", endpoint: "Endpoint"
};
const ACTION_LABEL: Record<string, string> = { created: "Registered", updated: "Edited", activated: "Activated", retired: "Retired", restored: "Restored", deleted: "Deleted" };

type Toast = { tone: "good" | "bad"; text: string } | null;
type Confirm = { model: AdminModel; report: ModelTestReport | null; code?: string; busy: boolean } | null;

export function ModelsPage({ onChanged }: { onChanged: () => void }) {
  const [data, setData] = useState<AdminModelList | null>(null);
  const [counts, setCounts] = useState<Record<string, number>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const [reports, setReports] = useState<Record<string, ModelTestReport>>({});
  const [editing, setEditing] = useState<AdminModel | "new" | null>(null);
  const [confirm, setConfirm] = useState<Confirm>(null);
  const [toast, setToast] = useState<Toast>(null);

  const say = (t: Toast) => { setToast(t); window.setTimeout(() => setToast(null), 5000); };
  const fail = (e: unknown, fallback: string) => say({ tone: "bad", text: e instanceof Error ? e.message : fallback });

  const load = useCallback(async () => {
    setLoading(true); setError("");
    try {
      const list = await adminListModels();
      setData(list);
      getScanCountsByModel([...list.models.map(m => m.id), "environment-default"]).then(setCounts).catch(() => undefined);
    } catch (e) { setError(e instanceof Error ? e.message : "Could not load the model registry."); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function run(id: string, fn: () => Promise<void>) {
    setBusy(id);
    try { await fn(); } finally { setBusy(null); }
  }
  const installPresets = () => run("presets", async () => {
    try {
      const r = await adminInstallPresets();
      say({ tone: "good", text: r.added.length ? `Added ${r.added.length} thesis model(s).${r.activeModelId ? ` Active: ${r.activeModelId}.` : ""}` : "All thesis models are already registered." });
      await load(); onChanged();
    } catch (e) { fail(e, "Could not add the thesis models."); }
  });
  const test = (m: AdminModel) => run(`test:${m.id}`, async () => {
    try {
      const { report } = await adminTestModel(m.id);
      setReports(r => ({ ...r, [m.id]: report }));
      say(report.ok ? { tone: "good", text: `${m.name}: all checks passed${report.latencyMs !== null ? ` (${report.latencyMs} ms)` : ""}.` } : { tone: "bad", text: `${m.name}: some checks failed — see the card.` });
    } catch (e) { fail(e, "Test failed."); }
  });
  async function activate(force: boolean) {
    if (!confirm) return;
    const m = confirm.model;
    setConfirm({ ...confirm, busy: true });
    try {
      const r = await adminActivateModel(m.id, force);
      if (r.report) setReports(x => ({ ...x, [m.id]: r.report! }));
      if (!r.activated) { setConfirm({ model: m, report: r.report, code: r.code, busy: false }); return; }
      setConfirm(null);
      say({ tone: "good", text: `${m.name} is now the active model. The web app switches within about 30 seconds.` });
      await load(); onChanged();
    } catch (e) { setConfirm(c => c ? { ...c, busy: false } : c); fail(e, "Activation failed."); }
  }
  const setStatus = (m: AdminModel, status: "standby" | "retired") => run(`status:${m.id}`, async () => {
    try { await adminUpdateModel(m.id, { status }); say({ tone: "good", text: `${m.name} ${status === "retired" ? "retired" : "restored"}.` }); await load(); }
    catch (e) { fail(e, "Could not change the status."); }
  });
  const remove = (m: AdminModel) => {
    if (!window.confirm(`Delete "${m.name}" from the registry? Saved scans keep their own model details.`)) return;
    void run(`delete:${m.id}`, async () => {
      try { await adminDeleteModel(m.id); say({ tone: "good", text: `${m.name} deleted.` }); await load(); }
      catch (e) { fail(e, "Could not delete the model."); }
    });
  };

  const models = data?.models || [];
  const active = models.find(m => m.id === data?.activeModelId) || null;
  const missingPresets = (data?.presets || []).filter(p => !p.installed);

  return <>
    <section className="page-heading">
      <div><p className="eyebrow">MODEL REGISTRY</p><h1>Models</h1><p className="muted">Register trained models, test them against the live service and choose which one the app uses. Switching needs no redeploy.</p></div>
      <div className="heading-actions">
        <button className="quiet-btn" onClick={() => void load()} disabled={loading}><RefreshCw size={15} className={loading ? "spin" : ""}/> Reload</button>
        {missingPresets.length > 0 && <button className="quiet-btn" onClick={installPresets} disabled={busy === "presets"}><Sparkles size={15}/> Add thesis models ({missingPresets.length})</button>}
        <button className="primary-btn" onClick={() => setEditing("new")}><Plus size={16}/> Register model</button>
      </div>
    </section>

    {toast && <div className={toast.tone === "good" ? "success-banner" : "error-banner"} role="status">{toast.tone === "good" ? <CheckCircle2 size={18}/> : <AlertCircle size={18}/>}<span>{toast.text}</span></div>}
    {error && <div className="error-banner" role="alert"><AlertCircle size={18}/><span>{error}</span></div>}

    {data && <section className="endpoint-panel">
      <div className="security-icon"><Server size={20}/></div>
      <div className="endpoint-text">
        <h3>Worker default endpoint</h3>
        <p>{data.defaultEndpoint.configured
          ? <>Models set to <strong>default endpoint</strong> call <code>{data.defaultEndpoint.url}</code> · token {data.defaultEndpoint.hasToken ? "set ✓" : "missing ✗"}{data.defaultEndpoint.hasHfToken ? " · private Space token set ✓" : ""}.</>
          : <>No default endpoint yet. Set the Worker secrets <code>AI_INFERENCE_URL</code> and <code>AI_INFERENCE_TOKEN</code> (see the deploy guide), or give a model its own custom endpoint.</>}</p>
      </div>
      <div className={`endpoint-state ${data.defaultEndpoint.configured ? "good" : "warn"}`}>{data.defaultEndpoint.configured ? "Configured" : "Not set"}</div>
    </section>}

    {loading && !data ? <div className="panel"><div className="loading-state"><LoaderCircle className="spin" size={20}/> Loading models…</div></div>
      : !models.length ? <div className="panel empty-registry">
        <Cpu size={30}/>
        <h2>No models registered yet</h2>
        <p>Add the three BI-EDE thesis models (T3 uniform ensemble — active, T3 weighted ensemble, T3 ConvNeXt-Tiny). They share one exported bundle and the Worker's default endpoint, so they work as soon as the inference service is deployed.</p>
        <button className="primary-btn" onClick={installPresets} disabled={busy === "presets"}>{busy === "presets" ? <LoaderCircle size={16} className="spin"/> : <Sparkles size={16}/>} Add thesis models</button>
      </div>
      : <>
        {active ? <ActiveBanner model={active} scans={counts[active.id]} report={reports[active.id]} testing={busy === `test:${active.id}`} onTest={() => test(active)}/>
          : <div className="preview-notice"><AlertCircle size={18}/> No registered model is active — the app uses the Worker's default endpoint directly (if configured). Activate a model below.</div>}
        <div className="model-grid">
          {models.map(m => <ModelCard key={m.id} model={m} active={m.id === data?.activeModelId} scans={counts[m.id]} report={reports[m.id]} busy={busy}
            onTest={() => test(m)} onActivate={() => setConfirm({ model: m, report: reports[m.id] || null, busy: false })}
            onEdit={() => setEditing(m)} onRetire={() => setStatus(m, "retired")} onRestore={() => setStatus(m, "standby")} onDelete={() => remove(m)}/>)}
        </div>
      </>}

    {data && <section className="panel events-panel">
      <div className="panel-heading"><div><h2>Change history</h2><p>Who registered, edited or switched models (newest first)</p></div><span className="subtle-icon"><History size={18}/></span></div>
      {data.events.length ? <ul className="event-list">{data.events.map(e => <li key={e.id || e.at}>
        <span className={`event-dot ev-${e.action}`}/>
        <div><strong>{ACTION_LABEL[e.action] || e.action}</strong> <code>{e.modelId}</code>{e.detail && <span className="event-detail"> — {e.detail}</span>}<div className="event-meta">{formatDate(e.at)} · {e.by}</div></div>
      </li>)}</ul> : <p className="muted">No changes recorded yet.</p>}
      {typeof counts["environment-default"] === "number" && counts["environment-default"] > 0 && <p className="sample-note">{counts["environment-default"]} scan(s) were made with the Worker's default endpoint before a registered model was active.</p>}
    </section>}

    {editing && <ModelEditor model={editing === "new" ? null : editing} onClose={() => setEditing(null)} onSaved={async m => {
      setEditing(null); say({ tone: "good", text: `${m.name} saved. Use “Test” to check it against the live service.` }); await load(); onChanged();
    }}/>}
    {confirm && <ActivateDialog state={confirm} onCancel={() => setConfirm(null)} onActivate={force => void activate(force)}/>}
  </>;
}

function ActiveBanner({ model, scans, report, testing, onTest }: { model: AdminModel; scans?: number; report?: ModelTestReport; testing: boolean; onTest: () => void }) {
  return <section className="active-banner">
    <div className="active-icon"><Power size={22}/></div>
    <div className="active-text">
      <p className="eyebrow">ACTIVE MODEL — USED FOR EVERY NEW SCAN</p>
      <h2>{model.name} <span className="version-pill">v{model.version}</span></h2>
      <p>{membersLabel(model.members)} · {fusionLabel(model.fusionMethod)}{model.profile ? <> · profile <code>{model.profile}</code></> : null}{typeof scans === "number" && scans >= 0 ? ` · ${scans} scan(s)` : ""}</p>
      {model.activatedAt && <p className="event-meta">Active since {formatDate(model.activatedAt)}</p>}
    </div>
    <div className="active-actions">
      <button className="quiet-btn on-dark" onClick={onTest} disabled={testing}>{testing ? <LoaderCircle size={15} className="spin"/> : <FlaskConical size={15}/>} Test now</button>
      {report && <span className={`test-badge ${report.ok ? "good" : "bad"}`}>{report.ok ? "Last test passed" : "Last test failed"}</span>}
    </div>
  </section>;
}

function ModelCard(p: {
  model: AdminModel; active: boolean; scans?: number; report?: ModelTestReport; busy: string | null;
  onTest: () => void; onActivate: () => void; onEdit: () => void; onRetire: () => void; onRestore: () => void; onDelete: () => void;
}) {
  const m = p.model;
  const ev = m.evaluation[0];
  const status = p.active ? "active" : m.status === "active" ? "standby" : m.status;
  return <article className={`model-card ${p.active ? "is-active" : ""} ${m.status === "retired" ? "is-retired" : ""}`}>
    <div className="model-card-top">
      <div className="min0"><h3>{m.name}</h3><div className="model-sub"><code>{m.id}</code> · v{m.version}</div></div>
      <span className={`status-pill st-${status}`}>{status === "active" ? "Active" : status === "retired" ? "Retired" : "Standby"}</span>
    </div>
    <div className="chip-row">
      <span className="chip role">{ROLE_LABEL[m.thesisRole]}</span>
      {m.members.map(b => <span key={b} className="chip"><Cpu size={11}/>{backboneLabel(b)}</span>)}
    </div>
    <dl className="model-facts">
      <div><dt>Fusion</dt><dd>{fusionLabel(m.fusionMethod)}</dd></div>
      <div><dt>Profile</dt><dd><code>{m.profile || "service default"}</code></dd></div>
      <div><dt>Training</dt><dd>{[m.regime, m.checkpointPolicy, m.seed !== null ? `seed ${m.seed}` : "", m.inputSize ? `${m.inputSize}px` : ""].filter(Boolean).join(" · ") || "—"}</dd></div>
      <div><dt>Endpoint</dt><dd>{m.endpoint.mode === "default" ? <>Worker default{m.endpoint.url ? <> · <code>{host(m.endpoint.url)}</code></> : " (not set)"}</> : <>Custom · <code>{host(m.endpoint.url)}</code> · token {m.endpoint.hasToken ? "✓" : "✗"}{m.endpoint.hasHfToken ? " · HF ✓" : ""}</>}</dd></div>
      <div><dt>Scans served</dt><dd>{typeof p.scans === "number" ? (p.scans < 0 ? "—" : p.scans) : "…"}</dd></div>
    </dl>
    {ev && <div className="metric-strip" title={ev.cohort}>
      <div><strong>{metric(ev.accuracy)}</strong><span>Accuracy</span></div>
      <div><strong>{metric(ev.macroF1)}</strong><span>Macro-F1</span></div>
      <div><strong>{metric(ev.auc)}</strong><span>AUC</span></div>
      <p>{ev.label}</p>
    </div>}
    {p.report && <TestChecks report={p.report}/>}
    <div className="card-actions">
      <button className="quiet-btn" onClick={p.onTest} disabled={p.busy === `test:${m.id}`}>{p.busy === `test:${m.id}` ? <LoaderCircle size={14} className="spin"/> : <FlaskConical size={14}/>} Test</button>
      {!p.active && m.status !== "retired" && <button className="primary-btn small" onClick={p.onActivate}><Rocket size={14}/> Activate</button>}
      <button className="quiet-btn" onClick={p.onEdit}><Pencil size={14}/> Edit</button>
      {!p.active && m.status !== "retired" && <button className="quiet-btn" onClick={p.onRetire} disabled={p.busy === `status:${m.id}`}><Archive size={14}/> Retire</button>}
      {m.status === "retired" && <button className="quiet-btn" onClick={p.onRestore} disabled={p.busy === `status:${m.id}`}><ArchiveRestore size={14}/> Restore</button>}
      {m.status === "retired" && <button className="danger-btn" onClick={p.onDelete} disabled={p.busy === `delete:${m.id}`}><Trash2 size={14}/> Delete</button>}
    </div>
  </article>;
}

function TestChecks({ report }: { report: ModelTestReport }) {
  return <ul className="check-list">{report.checks.map(c => <li key={c.id} className={c.ok ? "ok" : c.id === "not_dummy" ? "warn" : "bad"}>
    {c.ok ? <CheckCircle2 size={14}/> : <XCircle size={14}/>}<span><strong>{CHECK_LABEL[c.id] || c.id}:</strong> {c.detail}</span>
  </li>)}</ul>;
}

function ActivateDialog({ state, onCancel, onActivate }: { state: NonNullable<Confirm>; onCancel: () => void; onActivate: (force: boolean) => void }) {
  const failed = state.code === "MODEL_TEST_FAILED" || state.code === "MODEL_IS_DUMMY";
  return <div className="modal-backdrop" onClick={onCancel}>
    <div className="modal-card" role="dialog" aria-modal="true" aria-label="Activate model" onClick={e => e.stopPropagation()}>
      <div className="modal-head"><h2>Activate “{state.model.name}”?</h2><button className="icon-btn" onClick={onCancel} aria-label="Close"><X size={18}/></button></div>
      <p className="muted">Every new scan in the web app will use this model. The Worker first re-tests the endpoint (health, class order, profile, backbones and one probe prediction) and only switches if the test passes. Past scans keep the model that produced them.</p>
      {failed && <div className="error-banner"><AlertCircle size={18}/><span>{state.code === "MODEL_IS_DUMMY" ? "The service is running a DUMMY test bundle — its predictions are meaningless." : "The connection test failed, so the model was not activated."}</span></div>}
      {state.report && <TestChecks report={state.report}/>}
      <div className="modal-actions">
        <button className="quiet-btn" onClick={onCancel} disabled={state.busy}>Cancel</button>
        {failed ? <button className="danger-btn" onClick={() => onActivate(true)} disabled={state.busy}>{state.busy ? <LoaderCircle size={15} className="spin"/> : <Rocket size={15}/>} Activate anyway</button>
          : <button className="primary-btn" onClick={() => onActivate(false)} disabled={state.busy}>{state.busy ? <><LoaderCircle size={15} className="spin"/> Testing…</> : <><Rocket size={15}/> Test &amp; activate</>}</button>}
      </div>
    </div>
  </div>;
}

type Form = {
  id: string; name: string; version: string; thesisRole: "primary" | "comparison" | "other"; description: string; descriptionBn: string;
  members: string[]; extraMembers: string; fusionMethod: FusionMethod; profile: string; regime: string; checkpointPolicy: string;
  seed: string; inputSize: string; endpointMode: "default" | "custom"; url: string; token: string; hfToken: string;
  clearToken: boolean; clearHfToken: boolean; evaluation: EvaluationRowForm[]; notes: string;
};
type EvaluationRowForm = { label: string; cohort: string; accuracy: string; macroF1: string; auc: string; note: string };

function toForm(m: AdminModel | null): Form {
  return {
    id: m?.id || "", name: m?.name || "", version: m?.version || "1.0.0", thesisRole: m?.thesisRole || "other",
    description: m?.description || "", descriptionBn: m?.descriptionBn || "",
    members: (m?.members || ["mobilenet_v3_small", "efficientnet_b0", "convnext_tiny"]).filter(b => KNOWN_BACKBONES.includes(b)),
    extraMembers: (m?.members || []).filter(b => !KNOWN_BACKBONES.includes(b)).join(", "),
    fusionMethod: m?.fusionMethod || "uniform_soft_voting", profile: m?.profile || "", regime: m?.regime || "",
    checkpointPolicy: m?.checkpointPolicy || "best_challenge", seed: m?.seed !== null && m?.seed !== undefined ? String(m.seed) : "",
    inputSize: m?.inputSize ? String(m.inputSize) : "384", endpointMode: m?.endpoint.mode || "default",
    url: m?.endpoint.mode === "custom" ? m.endpoint.url || "" : "", token: "", hfToken: "", clearToken: false, clearHfToken: false,
    evaluation: (m?.evaluation || []).map(r => ({ label: r.label, cohort: r.cohort, accuracy: num(r.accuracy), macroF1: num(r.macroF1), auc: num(r.auc), note: r.note })),
    notes: m?.notes || ""
  };
}
const num = (v: number | null) => v === null || v === undefined ? "" : String(v);
const orNull = (v: string) => v.trim() === "" ? null : Number(v);

function ModelEditor({ model, onClose, onSaved }: { model: AdminModel | null; onClose: () => void; onSaved: (m: AdminModel) => void }) {
  const [f, setF] = useState<Form>(() => toForm(model));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const set = <K extends keyof Form>(k: K, v: Form[K]) => setF(x => ({ ...x, [k]: v }));
  const allMembers = [...f.members, ...f.extraMembers.split(",").map(s => s.trim()).filter(Boolean)];
  const single = allMembers.length === 1;

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSaving(true); setError("");
    const input: ModelInput = {
      name: f.name, version: f.version, thesisRole: f.thesisRole, description: f.description, descriptionBn: f.descriptionBn,
      members: allMembers, fusionMethod: single ? "single_model" : f.fusionMethod === "single_model" ? "uniform_soft_voting" : f.fusionMethod,
      profile: f.profile.trim() || null, regime: f.regime, checkpointPolicy: f.checkpointPolicy,
      seed: orNull(f.seed), inputSize: orNull(f.inputSize), notes: f.notes,
      evaluation: f.evaluation.filter(r => r.label.trim()).map((r): EvaluationRow => ({
        label: r.label, cohort: r.cohort, accuracy: orNull(r.accuracy), macroF1: orNull(r.macroF1), auc: orNull(r.auc), note: r.note
      })),
      endpoint: f.endpointMode === "default" ? { mode: "default" } : {
        mode: "custom", url: f.url, ...(f.token ? { token: f.token } : {}), ...(f.hfToken ? { hfToken: f.hfToken } : {}),
        ...(f.clearToken ? { clearToken: true } : {}), ...(f.clearHfToken ? { clearHfToken: true } : {})
      }
    };
    try {
      const { model: saved } = model ? await adminUpdateModel(model.id, input) : await adminCreateModel({ ...input, id: f.id.trim().toLowerCase() });
      onSaved(saved);
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save the model."); setSaving(false); }
  }

  const evalRow = (i: number, k: keyof EvaluationRowForm, v: string) => set("evaluation", f.evaluation.map((r, j) => j === i ? { ...r, [k]: v } : r));

  return <div className="modal-backdrop" onClick={onClose}>
    <form className="modal-card wide" role="dialog" aria-modal="true" aria-label={model ? "Edit model" : "Register model"} onClick={e => e.stopPropagation()} onSubmit={submit}>
      <div className="modal-head"><h2>{model ? `Edit ${model.name}` : "Register a model"}</h2><button type="button" className="icon-btn" onClick={onClose} aria-label="Close"><X size={18}/></button></div>
      <p className="muted">The model's inference service must speak contract <code>bi-ede-inference/2</code> and output exactly healthy, fungal, mosaic_virus. Use “Test” after saving.</p>

      <fieldset><legend>Identity</legend>
        <div className="form-grid">
          {!model && <Field label="ID (permanent)" hint="lowercase-with-hyphens, e.g. bi-ede-v2"><input required value={f.id} onChange={e => set("id", e.target.value)} pattern="[a-z0-9][a-z0-9-]{2,63}" placeholder="bi-ede-t3-convnext-v2"/></Field>}
          <Field label="Display name"><input required maxLength={120} value={f.name} onChange={e => set("name", e.target.value)}/></Field>
          <Field label="Version"><input required maxLength={30} value={f.version} onChange={e => set("version", e.target.value)}/></Field>
          <Field label="Role"><select value={f.thesisRole} onChange={e => set("thesisRole", e.target.value as Form["thesisRole"])}><option value="primary">Primary thesis method</option><option value="comparison">Thesis comparison</option><option value="other">Other</option></select></Field>
        </div>
        <Field label="Description (English)"><textarea rows={2} maxLength={1000} value={f.description} onChange={e => set("description", e.target.value)}/></Field>
        <Field label="Description (Bangla, optional)"><textarea rows={2} maxLength={1000} value={f.descriptionBn} onChange={e => set("descriptionBn", e.target.value)}/></Field>
      </fieldset>

      <fieldset><legend>Architecture</legend>
        <div className="check-row">{KNOWN_BACKBONES.map(b => <label key={b} className="check-pill"><input type="checkbox" checked={f.members.includes(b)} onChange={e => set("members", e.target.checked ? [...f.members, b] : f.members.filter(x => x !== b))}/>{backboneLabel(b)}</label>)}</div>
        <div className="form-grid">
          <Field label="Other backbones" hint="comma-separated names as in the bundle, e.g. resnet50"><input value={f.extraMembers} onChange={e => set("extraMembers", e.target.value)}/></Field>
          <Field label="Fusion"><select value={single ? "single_model" : f.fusionMethod} disabled={single} onChange={e => set("fusionMethod", e.target.value as FusionMethod)}>
            {single ? <option value="single_model">Single backbone</option> : <><option value="uniform_soft_voting">Uniform soft voting</option><option value="weighted_soft_voting">Weighted soft voting (weights in the bundle)</option></>}
          </select></Field>
          <Field label="Bundle profile" hint="profile id inside the bundle, e.g. t3_uniform; empty = service default"><input value={f.profile} onChange={e => set("profile", e.target.value)} placeholder="t3_uniform"/></Field>
          <Field label="Regime"><input maxLength={20} value={f.regime} onChange={e => set("regime", e.target.value)} placeholder="T3"/></Field>
          <Field label="Checkpoint policy"><input maxLength={40} value={f.checkpointPolicy} onChange={e => set("checkpointPolicy", e.target.value)}/></Field>
          <Field label="Seed"><input inputMode="numeric" value={f.seed} onChange={e => set("seed", e.target.value)}/></Field>
          <Field label="Input size (px)"><input inputMode="numeric" value={f.inputSize} onChange={e => set("inputSize", e.target.value)}/></Field>
        </div>
      </fieldset>

      <fieldset><legend>Endpoint</legend>
        <div className="check-row">
          <label className="check-pill"><input type="radio" name="ep" checked={f.endpointMode === "default"} onChange={() => set("endpointMode", "default")}/>Worker default endpoint</label>
          <label className="check-pill"><input type="radio" name="ep" checked={f.endpointMode === "custom"} onChange={() => set("endpointMode", "custom")}/>Custom endpoint</label>
        </div>
        {f.endpointMode === "custom" && <div className="form-grid">
          <Field label="Service URL" hint="https://<user>-<space>.hf.space (…/predict is added)"><input required type="url" value={f.url} onChange={e => set("url", e.target.value)} placeholder="https://name-space.hf.space"/></Field>
          <Field label="Inference token" hint={model?.endpoint.hasToken ? "set — leave empty to keep" : "INFERENCE_TOKEN of that service"}><input type="password" autoComplete="new-password" value={f.token} onChange={e => set("token", e.target.value)} placeholder={model?.endpoint.hasToken ? "••••••••" : ""}/></Field>
          <Field label="HF read token (private Space only)" hint={model?.endpoint.hasHfToken ? "set — leave empty to keep" : "optional"}><input type="password" autoComplete="new-password" value={f.hfToken} onChange={e => set("hfToken", e.target.value)} placeholder={model?.endpoint.hasHfToken ? "••••••••" : ""}/></Field>
          {model?.endpoint.hasToken && <label className="check-pill"><input type="checkbox" checked={f.clearToken} onChange={e => set("clearToken", e.target.checked)}/>Remove saved inference token</label>}
          {model?.endpoint.hasHfToken && <label className="check-pill"><input type="checkbox" checked={f.clearHfToken} onChange={e => set("clearHfToken", e.target.checked)}/>Remove saved HF token</label>}
        </div>}
        <p className="field-hint">Tokens are stored server-side only and are never shown again.</p>
      </fieldset>

      <fieldset><legend>Evaluation shown in the app</legend>
        {f.evaluation.map((r, i) => <div key={i} className="eval-row">
          <input placeholder="Label, e.g. External field test (thesis)" value={r.label} onChange={e => evalRow(i, "label", e.target.value)} maxLength={120}/>
          <input placeholder="Cohort / setting" value={r.cohort} onChange={e => evalRow(i, "cohort", e.target.value)} maxLength={200}/>
          <input placeholder="Acc %" inputMode="decimal" value={r.accuracy} onChange={e => evalRow(i, "accuracy", e.target.value)}/>
          <input placeholder="Macro-F1 %" inputMode="decimal" value={r.macroF1} onChange={e => evalRow(i, "macroF1", e.target.value)}/>
          <input placeholder="AUC %" inputMode="decimal" value={r.auc} onChange={e => evalRow(i, "auc", e.target.value)}/>
          <button type="button" className="icon-btn" aria-label="Remove row" onClick={() => set("evaluation", f.evaluation.filter((_, j) => j !== i))}><X size={16}/></button>
          <input className="span-all" placeholder="Note (optional)" value={r.note} onChange={e => evalRow(i, "note", e.target.value)} maxLength={300}/>
        </div>)}
        {f.evaluation.length < 8 && <button type="button" className="quiet-btn" onClick={() => set("evaluation", [...f.evaluation, { label: "", cohort: "", accuracy: "", macroF1: "", auc: "", note: "" }])}><Plus size={14}/> Add result row</button>}
        <p className="field-hint">Only enter numbers from frozen evaluations (thesis/report) — never from app uploads.</p>
      </fieldset>

      <Field label="Internal notes"><textarea rows={2} maxLength={2000} value={f.notes} onChange={e => set("notes", e.target.value)}/></Field>
      {error && <div className="error-banner" role="alert"><AlertCircle size={18}/><span>{error}</span></div>}
      <div className="modal-actions">
        <button type="button" className="quiet-btn" onClick={onClose} disabled={saving}>Cancel</button>
        <button type="submit" className="primary-btn" disabled={saving || !allMembers.length}>{saving ? <LoaderCircle size={15} className="spin"/> : <CheckCircle2 size={15}/>} {model ? "Save changes" : "Register model"}</button>
      </div>
    </form>
  </div>;
}

function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return <label className="form-field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}
function host(url: string | null) { if (!url) return "not set"; try { return new URL(url).host; } catch { return url; } }
function formatDate(value?: string | null) { const d = value ? new Date(value) : null; return d && !Number.isNaN(d.getTime()) ? d.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—"; }
