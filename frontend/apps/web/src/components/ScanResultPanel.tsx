import { CheckCircle2, Cpu, ShieldAlert } from "lucide-react";
import {
  argmaxClass, CLASSES, CLASS_ORDER, FUSION_LABELS, memberLabel, percent, probabilityRows, reviewFlags,
  type ClassId, type ScanResult
} from "@eggplant/shared";
import { ClassBadge, FlagChips, Notice, ProbabilityBar } from "./ui";

/** Full, honest presentation of one ensemble prediction. */
export function ScanResultPanel({ scan, imageUrl, compact = false }: { scan: ScanResult; imageUrl?: string; compact?: boolean }) {
  const flags = reviewFlags(scan);
  const rows = probabilityRows(scan);
  const info = (CLASSES as Record<string, (typeof CLASSES)[ClassId]>)[scan.classId];
  const members = scan.members || [];

  return <div className={compact ? "space-y-5" : "panel p-6 space-y-6"}>
    {!compact && <div className="flex items-center gap-2 text-leaf font-bold"><CheckCircle2/> Analysis complete</div>}

    <div className={`grid gap-5 ${imageUrl ? "md:grid-cols-[220px_1fr]" : ""}`}>
      {imageUrl && <img src={imageUrl} alt="Analyzed eggplant leaf" className="w-full max-h-64 object-contain rounded-2xl bg-[#f3f6f3] border border-slate-100"/>}
      <div className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="text-xs text-slate-400 uppercase tracking-wider">Ensemble prediction</div>
            <div className="mt-2"><ClassBadge classId={scan.classId} size="lg"/></div>
            {info && <p className="text-sm text-slate-500 mt-3 max-w-xl leading-6">{info.summary}</p>}
          </div>
          <div className="rounded-2xl bg-mint px-5 py-4 text-center min-w-[130px]">
            <div className="text-3xl font-extrabold text-forest">{percent(scan.confidence)}</div>
            <div className="text-xs text-leaf font-bold">Fused probability</div>
          </div>
        </div>
        <FlagChips flags={flags}/>
      </div>
    </div>

    <div className="grid lg:grid-cols-2 gap-6">
      <section>
        <h3 className="text-sm font-bold mb-3">Probability for each study class</h3>
        <div className="space-y-3">{rows.map(r => <ProbabilityBar key={r.classId} label={r.label} value={r.probability} highlight={r.classId === scan.classId}/>)}</div>
        <p className="text-[11px] text-slate-400 mt-3 leading-5">
          Probabilities are the model's softmax outputs, not verified diagnostic certainty. They have not been calibrated for field use.
        </p>
      </section>

      <section>
        <h3 className="text-sm font-bold mb-3 flex items-center gap-2"><Cpu size={16}/> Individual backbones</h3>
        {members.length ? <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="text-slate-400"><tr><th className="text-left p-2">Model</th>{CLASS_ORDER.map(id => <th key={id} className="text-right p-2">{CLASSES[id].label}</th>)}</tr></thead>
            <tbody>{members.map(m => {
              const vote = argmaxClass(m.probabilities);
              return <tr key={m.name} className="border-t border-slate-100">
                <td className="p-2 font-semibold whitespace-nowrap">{memberLabel(m.name)}</td>
                {CLASS_ORDER.map(id => <td key={id} className={`p-2 text-right tabular-nums ${vote === id ? "font-extrabold text-forest" : "text-slate-500"}`}>{percent(m.probabilities[id], 1)}</td>)}
              </tr>;
            })}</tbody>
          </table>
          <p className="text-[11px] text-slate-400 mt-2">Bold = each backbone's own top class. Fusion: {FUSION_LABELS[scan.fusionMethod || ""] || scan.fusionMethod || "not reported"}.</p>
        </div> : <p className="text-sm text-slate-400">Per-backbone outputs were not returned for this record.</p>}
      </section>
    </div>

    {scan.model && <div className="text-[11px] text-slate-400 border-t border-slate-100 pt-3 flex flex-wrap gap-x-4 gap-y-1">
      <span>Model bundle: <code className="text-slate-500">{scan.model.bundleId}</code></span>
      {scan.model.regime && <span>Regime: {scan.model.regime}</span>}
      {scan.model.checkpointPolicy && <span>Checkpoint: {scan.model.checkpointPolicy}</span>}
      {scan.model.seed !== undefined && <span>Seed: {scan.model.seed}</span>}
      {scan.model.inputSize && <span>Input: {scan.model.inputSize}px</span>}
      {typeof scan.inferenceMs === "number" && <span>Server time: {scan.inferenceMs} ms</span>}
    </div>}

    {scan.model?.dummy && <Notice tone="danger"><strong>Test model.</strong> This result came from a dummy plumbing-test model bundle. It says nothing about the leaf.</Notice>}
    <Notice tone="warn">
      <strong className="inline-flex items-center gap-1"><ShieldAlert size={15}/> Closed-set screening only.</strong> The model can only choose between Healthy, Fungal leaf disease and Mosaic Virus.
      It cannot recognise other problems (for example White Mold, wilt or insect damage) and will still pick one of the three. Do not apply pesticides based on this result alone — confirm with an agriculture extension officer.
    </Notice>
  </div>;
}
