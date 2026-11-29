import { Ban, Leaf } from "lucide-react";
import { CLASSES, CLASS_ORDER, OUT_OF_SCOPE } from "@eggplant/shared";
import { ClassBadge, Notice, PageHeading } from "../components/ui";

export default function Library() {
  return <div className="space-y-7">
    <PageHeading eyebrow="Disease guide" title="The three classes the model can recognise" text="This model was built for exactly three leaf conditions. The descriptions below are general guidance for growers, not a diagnosis protocol."/>
    <div className="grid lg:grid-cols-3 gap-4">{CLASS_ORDER.map(id => {
      const c = CLASSES[id];
      return <article className="panel p-6 flex flex-col" key={id}>
        <div className="flex items-center justify-between"><div className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center"><Leaf/></div><span className="text-[10px] font-bold text-slate-400 tracking-wider">CLASS {c.index}</span></div>
        <div className="mt-4"><ClassBadge classId={id} size="lg"/></div>
        <p className="text-sm text-slate-500 leading-6 mt-3">{c.summary}</p>
        <div className="mt-4 text-sm"><strong className="text-forest">What you may see</strong><ul className="list-disc pl-5 text-slate-500 mt-1 space-y-1">{c.visibleSigns.map(s => <li key={s}>{s}</li>)}</ul></div>
        <div className="mt-4 text-sm"><strong className="text-forest">General care</strong><ul className="list-disc pl-5 text-slate-500 mt-1 space-y-1">{c.generalCare.map(s => <li key={s}>{s}</li>)}</ul></div>
        <p className="text-[11px] text-slate-400 leading-5 mt-auto pt-4 border-t border-slate-100">{c.studyNote}</p>
      </article>;
    })}</div>

    <section className="panel p-6">
      <div className="flex items-center gap-2"><Ban size={18} className="text-rose-500"/><h2 className="font-bold text-lg">Not covered by this model</h2></div>
      <p className="text-sm text-slate-500 mt-2">The model always answers with one of the three classes above. If your plant has one of these problems, the result will be wrong — ask an expert instead.</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">{OUT_OF_SCOPE.map(o => <div key={o.name} className="rounded-xl bg-[#f7f9f7] border border-slate-100 p-3"><div className="text-sm font-semibold">{o.name}</div><div className="text-xs text-slate-400 mt-1">{o.note}</div></div>)}</div>
    </section>
    <Notice tone="warn">Similar-looking symptoms can have different causes (fungal, bacterial, viral, nutrient or pest damage). Before buying or spraying any chemical, consult your local agriculture extension officer.</Notice>
  </div>;
}
