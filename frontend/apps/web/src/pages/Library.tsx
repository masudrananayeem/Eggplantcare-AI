import { Ban, Leaf } from "lucide-react";
import { CLASS_ORDER } from "@eggplant/shared";
import { ClassBadge, Notice, PageHeading } from "../components/ui";
import { useI18n } from "../i18n";

export default function Library() {
  const { t, num, th } = useI18n();
  return <div className="space-y-7">
    <PageHeading eyebrow={t("lib.eyebrow")} title={t("lib.title")} text={t("lib.lead")}/>
    <div className="grid lg:grid-cols-3 gap-4">{CLASS_ORDER.map(id => {
      const c = th.classes[id];
      return <article className="panel p-6 flex flex-col" key={id}>
        <div className="flex items-center justify-between"><div className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center"><Leaf/></div><span className="text-[10px] font-bold text-slate-400 tracking-wider">{t("lib.class", { n: num(c.index) })}</span></div>
        <div className="mt-4"><ClassBadge classId={id} size="lg"/></div>
        <p className="text-sm text-slate-500 leading-6 mt-3">{c.summary}</p>
        <div className="mt-4 text-sm"><strong className="text-forest">{t("lib.see")}</strong><ul className="list-disc pl-5 text-slate-500 mt-1 space-y-1">{c.visibleSigns.map(s => <li key={s}>{s}</li>)}</ul></div>
        <div className="mt-4 text-sm"><strong className="text-forest">{t("lib.care")}</strong><ul className="list-disc pl-5 text-slate-500 mt-1 space-y-1">{c.generalCare.map(s => <li key={s}>{s}</li>)}</ul></div>
        <p className="text-[11px] text-slate-400 leading-5 mt-auto pt-4 border-t border-slate-100">{c.studyNote}</p>
      </article>;
    })}</div>

    <section className="panel p-6">
      <div className="flex items-center gap-2"><Ban size={18} className="text-rose-500"/><h2 className="font-bold text-lg">{t("lib.notCovered")}</h2></div>
      <p className="text-sm text-slate-500 mt-2">{t("lib.notCoveredText")}</p>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3 mt-4">{th.outOfScope.map(o => <div key={o.name} className="rounded-xl bg-[#f7f9f7] border border-slate-100 p-3"><div className="text-sm font-semibold">{o.name}</div><div className="text-xs text-slate-400 mt-1">{o.note}</div></div>)}</div>
    </section>
    <Notice tone="warn">{t("lib.warn")}</Notice>
  </div>;
}
