import { useState, type ReactNode } from "react";
import { Award, CheckCircle2, ChevronDown, Cpu, Database, FlaskConical, GraduationCap, Layers, Lock, RefreshCw, ShieldCheck, XCircle } from "lucide-react";
import {
  CLASS_ORDER, ENSEMBLE_BENCHMARK, ENSEMBLE_MEMBERS, fusionLabel, memberLabel, metric, PROJECT_INFO, type EvaluationRow
} from "@eggplant/shared";
import { useI18n } from "../i18n";
import { Notice, PageHeading } from "../components/ui";
import { serviceSummary, useService } from "../service";

export default function ModelPage() {
  const service = useService();
  const status = serviceSummary(service);
  const active = service.model?.active || null;
  const info = service.model?.info;
  const { t, num, date, lang, th } = useI18n();
  const card = th.modelCard;
  const results = th.results;
  const orderOk = !info?.classOrder?.length || info.classOrder.join(",") === CLASS_ORDER.join(",");
  const members = active?.members?.length ? active.members : (info?.members || []).map(m => m.name || "").filter(Boolean);
  const description = active ? (lang === "bn" && active.descriptionBn ? active.descriptionBn : active.description) : "";
  const roleKey = active ? (`model.role.${active.thesisRole}` as const) : null;
  const servedRow = active?.profile ? results.rows.find(r => r.id === active.profile) : undefined;

  return <div className="max-w-6xl mx-auto space-y-6">
    <PageHeading eyebrow={t("model.eyebrow")} title={t("nav.model")} text={<span className="text-sm">{card.title}</span>}/>

    {/* Active model */}
    <section className="panel overflow-hidden">
      <div className="model-hero p-6 md:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="text-[11px] font-extrabold tracking-[.18em] uppercase text-[#9be0ae]">{t("model.active")}</div>
            <h2 className="text-2xl md:text-3xl font-extrabold text-white mt-2">{active?.name || info?.bundleId || t("dash.noActiveModel")}</h2>
            <div className="flex flex-wrap items-center gap-2 mt-3">
              {active?.version && <span className="hero-chip">v{active.version}</span>}
              {roleKey && <span className="hero-chip hero-chip-strong"><Award size={13}/>{t(roleKey)}</span>}
              {members.length > 0 && <span className="hero-chip"><Layers size={13}/>{members.length > 1 ? `${num(members.length)} × backbone` : "1 × backbone"}</span>}
            </div>
          </div>
          <button className="hero-btn" onClick={service.refresh}><RefreshCw size={15} className={service.checking ? "animate-spin" : ""}/> {t("model.recheck")}</button>
        </div>
        {description && <p className="text-green-50/85 text-sm leading-6 mt-4 max-w-3xl">{description}</p>}
        <div className={`mt-4 inline-flex items-center gap-2 text-xs font-bold rounded-full px-3 py-1.5 bg-white/10 status-hero-${status.tone}`}><span className="status-led"/>{t(status.key)}</div>
      </div>

      <div className="p-6 grid lg:grid-cols-[1.1fr_.9fr] gap-6">
        <div>
          {members.length > 0 && <div className="grid sm:grid-cols-3 gap-3">{members.map(m => {
            const b = ENSEMBLE_MEMBERS.find(x => x.id === m);
            const w = info?.fusionWeights?.[m];
            return <div key={m} className="rounded-2xl border border-[#e3ece5] bg-[#f8fbf8] p-4">
              <div className="flex items-center gap-2 text-forest font-bold text-sm"><Cpu size={16}/>{memberLabel(m)}</div>
              {b && <div className="text-[11px] text-slate-500 mt-1">{b.role} · {num(b.paramsM)} M</div>}
              {typeof w === "number" && active?.fusionMethod === "weighted_soft_voting" && <div className="text-[11px] text-slate-500 mt-1">{t("model.weights")}: <strong>{w.toFixed(2)}</strong></div>}
            </div>;
          })}</div>}
          <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 mt-5 text-sm">
            <Row k={t("model.fusion")} v={fusionLabel(active?.fusionMethod || info?.fusionMethod)}/>
            <Row k={t("model.profile")} v={<code>{active?.profile || info?.profile || "—"}</code>}/>
            <Row k={t("model.regime")} v={active?.regime || info?.regime || "—"}/>
            <Row k={t("model.checkpoint")} v={active?.checkpointPolicy || info?.checkpointPolicy || "—"}/>
            <Row k={t("model.seed")} v={active?.seed ?? info?.seed ?? "—"}/>
            <Row k={t("model.input")} v={(active?.inputSize || info?.inputSize) ? `${active?.inputSize || info?.inputSize}px · ${info?.resizeMode || "letterbox"}` : "—"}/>
            {active?.activatedAt && <Row k={t("model.active")} v={t("model.activeSince", { date: date(active.activatedAt) })}/>}
            <Row k={t("model.order")} v={<span className={orderOk ? "" : "text-rose-600 font-bold"}>{info?.classOrder?.join(", ") || CLASS_ORDER.join(", ")}{!orderOk && t("model.orderBad")}</span>}/>
          </dl>
          {!service.health?.aiConfigured && <p className="text-sm text-slate-500 mt-4">{t("model.none")}</p>}
          {service.model?.configured && !active && <p className="text-xs text-slate-400 mt-4">{t("model.envModel")}</p>}
          {info?.dummy && <div className="mt-4"><Notice tone="danger"><strong>{t("model.dummyTitle")}</strong> {t("model.dummyText")}</Notice></div>}
        </div>

        <div className="rounded-2xl border border-[#e3ece5] p-5">
          <h3 className="font-bold flex items-center gap-2"><FlaskConical size={17}/>{t("model.thesisPerf")}</h3>
          {active?.evaluation?.length ? <div className="space-y-4 mt-4">{active.evaluation.map((row, i) => <EvalRow key={i} row={row}/>)}</div>
            : servedRow ? <EvalRow row={{ label: servedRow.method, cohort: results.cohort, accuracy: servedRow.accuracy, macroF1: servedRow.macroF1, auc: servedRow.auc, note: "" }}/>
            : <p className="text-sm text-slate-400 mt-4">{t("model.noPerf")}</p>}
          {!active?.evaluation?.some(r => r.note) && <p className="text-[11px] text-slate-400 mt-4 leading-5">{t("model.perfNote")}</p>}
        </div>
      </div>

      {info && <Details title={t("model.tech")}>
        <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 text-sm">
          <Row k={t("model.bundle")} v={<code className="break-all">{info.bundleId || "—"}</code>}/>
          <Row k={t("model.freeze")} v={<code className="break-all">{info.freezeRecordSha256 || t("model.notProvided")}</code>}/>
          <Row k="Manifest SHA-256" v={<code className="break-all text-xs">{info.manifestSha256 || "—"}</code>}/>
          <div className="sm:col-span-2"><dt className="text-xs text-slate-400">{t("model.members")}</dt><dd className="mt-1 space-y-1">{(info.members || []).map(m => <div key={m.name} className="text-xs"><strong>{memberLabel(m.name || "")}</strong> <code className="text-slate-400 break-all">{m.sha256}</code></div>)}</dd></div>
        </dl>
      </Details>}
    </section>

    {/* Thesis results */}
    <section className="panel p-6">
      <h2 className="font-bold text-lg flex items-center gap-2"><Award size={18}/> {t("model.results")}</h2>
      <p className="text-xs text-slate-400 mt-1">{results.cohort}</p>
      {/* Cards on phones, table on larger screens */}
      <ul className="sm:hidden space-y-2 mt-4">{results.rows.map(r => {
        const served = active?.profile === r.id;
        return <li key={r.id} className={`rounded-2xl border p-3 ${served ? "border-[#cfe5d6] bg-[#eef7f0]" : "border-slate-100"}`}>
          <div className="text-sm font-semibold">{r.method}{served && <span className="ml-2 text-[10px] font-extrabold uppercase tracking-wider text-leaf bg-white border border-[#cfe5d6] rounded-full px-2 py-0.5">{t("model.inApp")}</span>}</div>
          <div className="grid grid-cols-3 gap-2 mt-2 text-center">
            {([["model.acc", r.accuracy], ["model.f1", r.macroF1], ["model.auc", r.auc]] as const).map(([k, v]) =>
              <div key={k}><div className={`text-sm tabular-nums ${k === "model.f1" ? "font-extrabold text-forest" : "font-semibold"}`}>{metric(v)}</div><div className="text-[10px] text-slate-400 uppercase tracking-wider">{t(k)}</div></div>)}
          </div>
        </li>;
      })}</ul>
      <div className="hidden sm:block overflow-x-auto mt-4">
        <table className="w-full text-sm min-w-[520px]">
          <thead className="text-xs text-slate-400"><tr><th className="text-left p-2">{t("model.method")}</th><th className="text-right p-2">{t("model.acc")}</th><th className="text-right p-2">{t("model.f1")}</th><th className="text-right p-2">{t("model.auc")}</th></tr></thead>
          <tbody>{results.rows.map(r => {
            const served = active?.profile === r.id;
            return <tr key={r.id} className={`border-t border-slate-100 ${served ? "bg-[#eef7f0]" : ""}`}>
              <td className="p-2 font-semibold">{r.method}{served && <span className="ml-2 text-[10px] font-extrabold uppercase tracking-wider text-leaf bg-white border border-[#cfe5d6] rounded-full px-2 py-0.5">{t("model.inApp")}</span>}</td>
              <td className="p-2 text-right tabular-nums">{metric(r.accuracy)}</td>
              <td className="p-2 text-right tabular-nums font-bold text-forest">{metric(r.macroF1)}</td>
              <td className="p-2 text-right tabular-nums">{metric(r.auc)}</td>
            </tr>;
          })}</tbody>
        </table>
      </div>
      <h3 className="text-sm font-bold mt-6">{t("model.hyp")}</h3>
      <div className="grid md:grid-cols-3 gap-3 mt-3">{results.hypotheses.map(h => <div key={h.id} className={`rounded-2xl border p-4 ${h.supported ? "border-[#cbe6d2] bg-[#f1f9f3]" : "border-[#f1e0b6] bg-[#fffaf0]"}`}>
        <div className="flex items-center justify-between"><span className="font-extrabold">{h.id} · {h.comparison}</span>
          <span className={`inline-flex items-center gap-1 text-[11px] font-bold ${h.supported ? "text-[#1f6b3e]" : "text-[#8c6315]"}`}>{h.supported ? <CheckCircle2 size={14}/> : <XCircle size={14}/>}{h.supported ? t("model.supported") : t("model.notSupported")}</span></div>
        <div className="text-2xl font-extrabold font-display mt-2 tabular-nums">{h.delta > 0 ? "+" : ""}{h.delta.toFixed(2)} <span className="text-xs font-semibold text-slate-400">pp</span></div>
        <div className="text-xs text-slate-500 tabular-nums">95% CI [{h.ci[0].toFixed(2)}, {h.ci[1].toFixed(2)}]</div>
      </div>)}</div>
      <p className="text-xs text-slate-500 mt-4 leading-5">{t("model.resultsNote")}</p>
    </section>

    <div className="grid lg:grid-cols-2 gap-5">
      <section className="panel p-6">
        <h2 className="font-bold text-lg">{t("model.design")}</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <Row k={t("model.task")} v={card.task}/>
          <Row k={t("model.classes")} v={CLASS_ORDER.map(id => `${num(th.classes[id].index)} ${th.classes[id].label}`).join(" · ")}/>
          <Row k={t("model.training")} v={card.trainingData}/>
          <Row k={t("model.external")} v={card.externalEvaluation}/>
        </dl>
        <ul className="mt-4 space-y-2">{card.method.map(m => <li key={m} className="flex gap-2 text-sm text-slate-600"><CheckCircle2 size={16} className="text-leaf shrink-0 mt-0.5"/>{m}</li>)}</ul>
      </section>

      <section className="panel p-6">
        <h2 className="font-bold text-lg flex items-center gap-2"><Cpu size={18}/> {t("model.efficiency")}</h2>
        <p className="text-xs text-slate-400 mt-1">{ENSEMBLE_BENCHMARK.hardware}</p>
        <table className="w-full text-sm mt-4">
          <thead className="text-xs text-slate-400"><tr><th className="text-left p-2">{t("model.backbones")}</th><th className="text-right p-2">{t("model.params")}</th><th className="text-right p-2">{t("model.latency")}</th></tr></thead>
          <tbody>
            {ENSEMBLE_MEMBERS.map(m => <tr key={m.id} className="border-t border-slate-100"><td className="p-2 font-semibold">{m.label}</td><td className="p-2 text-right tabular-nums">{num(m.paramsM)} M</td><td className="p-2 text-right tabular-nums">{num(m.latencyMs)} ms</td></tr>)}
            <tr className="border-t border-slate-200 font-bold"><td className="p-2">{t("model.ensemble")}</td><td className="p-2 text-right tabular-nums">{num(ENSEMBLE_BENCHMARK.paramsM)} M</td><td className="p-2 text-right tabular-nums">{num(ENSEMBLE_BENCHMARK.latencyMs)} ms</td></tr>
          </tbody>
        </table>
      </section>
    </div>

    <section className="panel p-6">
      <h2 className="font-bold text-lg flex items-center gap-2"><ShieldCheck size={18}/> {t("model.data")}</h2>
      <div className="grid md:grid-cols-3 gap-4 mt-4 text-sm">
        <Card icon={<Lock size={18}/>} t={t("model.d1t")} d={t("model.d1")}/>
        <Card icon={<Database size={18}/>} t={t("model.d2t")} d={t("model.d2")}/>
        <Card icon={<FlaskConical size={18}/>} t={t("model.d3t")} d={t("model.d3")}/>
      </div>
    </section>

    <section className="panel p-6">
      <h2 className="font-bold text-lg flex items-center gap-2"><GraduationCap size={18}/> {t("model.project")}</h2>
      <dl className="grid md:grid-cols-2 gap-x-8 gap-y-3 mt-4 text-sm">
        <Row k={t("model.thesisTitle")} v={card.title}/>
        <Row k={t("model.projectId")} v={`${PROJECT_INFO.projectId} · ${PROJECT_INFO.programme}`}/>
        <Row k={t("model.team")} v={<span className="space-y-0.5 block">{PROJECT_INFO.team.map(m => <span key={m.id} className="block">{m.name} <span className="text-slate-400">({m.id})</span></span>)}</span>}/>
        <Row k={`${t("model.supervisor")} / ${t("model.coSupervisor")}`} v={<span className="block">{PROJECT_INFO.supervisor.name}, {PROJECT_INFO.supervisor.title}<br/>{PROJECT_INFO.coSupervisor.name}, {PROJECT_INFO.coSupervisor.title}</span>}/>
        <Row k="" v={`${PROJECT_INFO.department}, ${PROJECT_INFO.university} · ${PROJECT_INFO.year}`}/>
      </dl>
    </section>
  </div>;
}

function EvalRow({ row }: { row: EvaluationRow }) {
  const { t } = useI18n();
  return <div>
    <div className="text-sm font-semibold">{row.label}</div>
    {row.cohort && <div className="text-[11px] text-slate-400 mt-0.5">{row.cohort}</div>}
    <div className="grid grid-cols-3 gap-2 mt-2">
      {([["model.acc", row.accuracy], ["model.f1", row.macroF1], ["model.auc", row.auc]] as const).map(([k, v]) =>
        <div key={k} className="rounded-xl bg-mint px-3 py-2 text-center"><div className="text-lg font-extrabold text-forest tabular-nums">{metric(v)}</div><div className="text-[10px] font-bold text-leaf uppercase tracking-wider">{t(k)}</div></div>)}
    </div>
    {row.note && <p className="text-[11px] text-slate-400 mt-2 leading-5">{row.note}</p>}
  </div>;
}

function Details({ title, children }: { title: string; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return <div className="border-t border-slate-100">
    <button type="button" onClick={() => setOpen(v => !v)} aria-expanded={open} className="w-full flex items-center justify-between px-6 py-4 text-sm font-bold text-slate-600 hover:bg-[#f8fbf8]">
      {title}<ChevronDown size={16} className={`transition ${open ? "rotate-180" : ""}`}/>
    </button>
    {open && <div className="px-6 pb-6">{children}</div>}
  </div>;
}
function Row({ k, v }: { k: string; v: ReactNode }) {
  return <div>{k && <dt className="text-xs text-slate-400">{k}</dt>}<dd className="mt-0.5 text-slate-700">{v}</dd></div>;
}
function Card({ icon, t, d }: { icon: ReactNode; t: string; d: string }) {
  return <div className="rounded-xl bg-[#f7f9f7] border border-slate-100 p-4"><div className="flex items-center gap-2 font-semibold text-forest">{icon}{t}</div><p className="text-xs text-slate-500 leading-5 mt-2">{d}</p></div>;
}
