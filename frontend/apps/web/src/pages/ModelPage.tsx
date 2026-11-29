import { CheckCircle2, CircleDashed, Database, FlaskConical, Lock, RefreshCw, ShieldCheck } from "lucide-react";
import { CLASSES, CLASS_ORDER, ENSEMBLE_MEMBERS, FUSION_LABELS, MODEL_CARD, memberLabel } from "@eggplant/shared";
import { Notice, PageHeading } from "../components/ui";
import { serviceSummary, useService } from "../service";

export default function ModelPage() {
  const service = useService();
  const status = serviceSummary(service);
  const info = service.model?.info;
  const orderOk = !info?.classOrder?.length || info.classOrder.join(",") === CLASS_ORDER.join(",");

  return <div className="max-w-5xl mx-auto space-y-6">
    <PageHeading eyebrow={`${MODEL_CARD.projectName} · model card`} title="About the model" text={MODEL_CARD.title}/>

    <section className="panel p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold text-lg">Connected model</h2>
        <button className="btn-secondary text-sm inline-flex items-center gap-2" onClick={service.refresh}><RefreshCw size={15} className={service.checking ? "animate-spin" : ""}/> Re-check</button>
      </div>
      <div className={`mt-3 inline-flex items-center gap-2 text-sm font-semibold status-${status.tone}`}><span className="status-led"/>{status.text}</div>
      {info ? <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-3 mt-5 text-sm">
        <Row k="Bundle ID" v={<code>{info.bundleId || "—"}</code>}/>
        <Row k="Training regime" v={info.regime || "—"}/>
        <Row k="Checkpoint policy" v={info.checkpointPolicy || "—"}/>
        <Row k="Seed" v={info.seed ?? "—"}/>
        <Row k="Fusion" v={FUSION_LABELS[info.fusionMethod || ""] || info.fusionMethod || "—"}/>
        <Row k="Input" v={info.inputSize ? `${info.inputSize}px · ${info.resizeMode || "—"}` : "—"}/>
        <Row k="Class order" v={<span className={orderOk ? "" : "text-rose-600 font-bold"}>{info.classOrder?.join(", ") || "—"}{!orderOk && " (does not match the study order!)"}</span>}/>
        <Row k="Freeze record SHA-256" v={<code className="break-all">{info.freezeRecordSha256 || "not provided"}</code>}/>
        <div className="sm:col-span-2"><dt className="text-xs text-slate-400">Members (ONNX SHA-256)</dt><dd className="mt-1 space-y-1">{(info.members || []).map(m => <div key={m.name} className="text-xs"><strong>{memberLabel(m.name || "")}</strong> <code className="text-slate-400 break-all">{m.sha256}</code></div>)}</dd></div>
      </dl> : <p className="text-sm text-slate-500 mt-4">{service.health?.aiConfigured ? "The model server did not return its details (it may be starting up)." : "No trained model is connected yet. When the frozen Stage 4 bundle is deployed, its version and file hashes appear here."}</p>}
      {info?.dummy && <div className="mt-4"><Notice tone="danger"><strong>Dummy test bundle connected.</strong> Its outputs are random-like and only prove that the pipeline works. Replace it with the frozen thesis bundle before any demonstration.</Notice></div>}
    </section>

    <div className="grid md:grid-cols-2 gap-5">
      <section className="panel p-6">
        <h2 className="font-bold text-lg">Design</h2>
        <dl className="mt-4 space-y-3 text-sm">
          <Row k="Task" v={MODEL_CARD.task}/>
          <Row k="Classes" v={CLASS_ORDER.map(id => `${CLASSES[id].index} ${CLASSES[id].label}`).join(" · ")}/>
          <Row k="Backbones" v={ENSEMBLE_MEMBERS.map(m => m.label).join(", ")}/>
          <Row k="Training data" v={MODEL_CARD.trainingData}/>
          <Row k="External evaluation" v={MODEL_CARD.externalEvaluation}/>
        </dl>
        <ul className="mt-4 space-y-2">{MODEL_CARD.method.map(m => <li key={m} className="flex gap-2 text-sm text-slate-600"><CheckCircle2 size={16} className="text-leaf shrink-0 mt-0.5"/>{m}</li>)}</ul>
      </section>

      <section className="panel p-6">
        <h2 className="font-bold text-lg flex items-center gap-2"><FlaskConical size={18}/> Evaluation results</h2>
        {MODEL_CARD.evaluation ? <dl className="mt-4 space-y-3 text-sm">
          <Row k="Cohort" v={MODEL_CARD.evaluation.cohort}/>
          <Row k="Macro-F1" v={`${MODEL_CARD.evaluation.macroF1} (95% CI ${MODEL_CARD.evaluation.ci95})`}/>
          <Row k="Source" v={MODEL_CARD.evaluation.source}/>
        </dl> : <div className="mt-4 flex gap-3 text-sm text-slate-500"><CircleDashed size={18} className="shrink-0 text-amber-500"/><p>Not reported yet. Accuracy numbers will be shown only after the frozen Stage 5 evaluation on the locked field test set — never from app usage or pilot runs.</p></div>}
      </section>
    </div>

    <section className="panel p-6">
      <h2 className="font-bold text-lg flex items-center gap-2"><ShieldCheck size={18}/> Your data and the research</h2>
      <div className="grid md:grid-cols-3 gap-4 mt-4 text-sm">
        <Card icon={<Lock size={18}/>} t="Private by default" d="Leaf photos are stored in your own folder. Other users cannot see them; administrators see only prediction summaries, not your photos."/>
        <Card icon={<Database size={18}/>} t="Not used to train or test" d="Photos uploaded here are not added to the thesis training, validation or field test sets. Any future use would need your consent and a documented protocol amendment."/>
        <Card icon={<FlaskConical size={18}/>} t="Traceable" d="Each scan stores the model bundle ID and the image's SHA-256 fingerprint, so results can be traced to a frozen model and checked against the study datasets."/>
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
