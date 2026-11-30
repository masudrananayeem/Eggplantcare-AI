import { CheckCircle2, CircleDashed, Database, FlaskConical, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { CLASS_ORDER, ENSEMBLE_MEMBERS, FUSION_LABELS, memberLabel } from "@eggplant/shared";
import { useI18n } from "../i18n";
import { Notice, PageHeading } from "../components/ui";
import { serviceSummary, useService } from "../service";

export default function ModelPage() {
  const service = useService();
  const status = serviceSummary(service);
  const info = service.model?.info;
  const { t, num, th } = useI18n();
  const card = th.modelCard;
  const orderOk = !info?.classOrder?.length || info.classOrder.join(",") === CLASS_ORDER.join(",");

  return <div className="max-w-5xl mx-auto space-y-6">
    <PageHeading eyebrow={t("model.eyebrow")} title={t("nav.model")} text={card.title}/>

    <section className="panel p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-lg">{t("model.connected")}</h2>
        <button className="btn-secondary text-sm inline-flex items-center gap-2" onClick={service.refresh}><RefreshCw size={15} className={service.checking ? "animate-spin" : ""}/> {t("model.recheck")}</button>
      </div>
      <div className={`mt-3 inline-flex items-center gap-2 text-sm font-semibold status-${status.tone}`}><span className="status-led"/>{t(status.key)}</div>
      {info ? <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 mt-5 text-sm">
        <Row k={t("model.bundle")} v={<code>{info.bundleId || "—"}</code>}/>
        <Row k={t("model.regime")} v={info.regime || "—"}/>
        <Row k={t("model.checkpoint")} v={info.checkpointPolicy || "—"}/>
        <Row k={t("model.seed")} v={info.seed ?? "—"}/>
        <Row k={t("model.fusion")} v={FUSION_LABELS[info.fusionMethod || ""] || info.fusionMethod || "—"}/>
        <Row k={t("model.input")} v={info.inputSize ? `${info.inputSize}px · ${info.resizeMode || "—"}` : "—"}/>
        <Row k={t("model.order")} v={<span className={orderOk ? "" : "text-rose-600 font-bold"}>{info.classOrder?.join(", ") || "—"}{!orderOk && t("model.orderBad")}</span>}/>
        <Row k={t("model.freeze")} v={<code className="break-all">{info.freezeRecordSha256 || t("model.notProvided")}</code>}/>
        <div className="sm:col-span-2"><dt className="text-xs text-slate-400">{t("model.members")}</dt><dd className="mt-1 space-y-1">{(info.members || []).map(m => <div key={m.name} className="text-xs"><strong>{memberLabel(m.name || "")}</strong> <code className="text-slate-400 break-all">{m.sha256}</code></div>)}</dd></div>
      </dl> : <p className="text-sm text-slate-500 mt-4">{service.health?.aiConfigured ? t("model.noInfo") : t("model.none")}</p>}
      {info?.dummy && <div className="mt-4"><Notice tone="danger"><strong>{t("model.dummyTitle")}</strong> {t("model.dummyText")}</Notice></div>}
    </section>

    <div className="grid md:grid-cols-2 gap-5">
      <section className="panel p-6">
        <h2 className="font-bold text-lg">{t("model.design")}</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <Row k={t("model.task")} v={card.task}/>
          <Row k={t("model.classes")} v={CLASS_ORDER.map(id => `${num(th.classes[id].index)} ${th.classes[id].label}`).join(" · ")}/>
          <Row k={t("model.backbones")} v={ENSEMBLE_MEMBERS.map(m => m.label).join(", ")}/>
          <Row k={t("model.training")} v={card.trainingData}/>
          <Row k={t("model.external")} v={card.externalEvaluation}/>
        </dl>
        <ul className="mt-4 space-y-2">{card.method.map(m => <li key={m} className="flex gap-2 text-sm text-slate-600"><CheckCircle2 size={16} className="text-leaf shrink-0 mt-0.5"/>{m}</li>)}</ul>
      </section>

      <section className="panel p-6">
        <h2 className="font-bold text-lg flex items-center gap-2"><FlaskConical size={18}/> {t("model.eval")}</h2>
        {card.evaluation ? <dl className="mt-4 space-y-3 text-sm">
          <Row k={t("model.cohort")} v={card.evaluation.cohort}/>
          <Row k="Macro-F1" v={`${card.evaluation.macroF1} (95% CI ${card.evaluation.ci95})`}/>
          <Row k={t("model.source")} v={card.evaluation.source}/>
        </dl> : <div className="mt-4 flex gap-3 text-sm text-slate-500"><CircleDashed size={18} className="shrink-0 text-amber-500"/><p>{t("model.pending")}</p></div>}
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
  </div>;
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return <div><dt className="text-xs text-slate-400">{k}</dt><dd className="mt-0.5 text-slate-700">{v}</dd></div>;
}
function Card({ icon, t, d }: { icon: React.ReactNode; t: string; d: string }) {
  return <div className="rounded-xl bg-[#f7f9f7] border border-slate-100 p-4"><div className="flex items-center gap-2 font-semibold text-forest">{icon}{t}</div><p className="text-xs text-slate-500 leading-5 mt-2">{d}</p></div>;
}
