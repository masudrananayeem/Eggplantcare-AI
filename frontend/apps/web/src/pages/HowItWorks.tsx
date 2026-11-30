import { NavLink } from "react-router-dom";
import { ArrowRight, Camera, ClipboardCheck, Cpu, Database, Layers, UploadCloud } from "lucide-react";
import { PageHeading } from "../components/ui";
import { useI18n, type MessageKey } from "../i18n";

const steps: { icon: JSX.Element; n: number }[] = [
  { icon: <Camera/>, n: 1 }, { icon: <UploadCloud/>, n: 2 }, { icon: <Database/>, n: 3 },
  { icon: <Layers/>, n: 4 }, { icon: <Cpu/>, n: 5 }, { icon: <ClipboardCheck/>, n: 6 }
];

export default function HowItWorks() {
  const { t, num } = useI18n();
  return <div className="max-w-5xl mx-auto space-y-7">
    <PageHeading eyebrow={t("how.eyebrow")} title={t("how.title")} text={t("how.lead")}/>
    <ol className="grid md:grid-cols-2 gap-4">{steps.map(s => <li key={s.n} className="panel p-6 list-none">
      <div className="flex items-center justify-between"><span className="text-xs font-extrabold tracking-widest text-leaf">{t("how.step", { n: num(s.n).padStart(2, num(0)) })}</span><span className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center">{s.icon}</span></div>
      <h2 className="font-bold text-lg mt-5">{t(`how.s${s.n}t` as MessageKey)}</h2><p className="text-sm text-slate-500 leading-6 mt-2">{t(`how.s${s.n}` as MessageKey)}</p>
    </li>)}</ol>
    <div className="rounded-2xl bg-[#eef6ef] p-6">
      <h2 className="font-bold text-forest">{t("how.limits")}</h2>
      <ul className="list-disc pl-5 text-sm text-slate-600 mt-3 space-y-2">
        {(["how.l1", "how.l2", "how.l3", "how.l4"] as const).map(k => <li key={k}>{t(k)}</li>)}
      </ul>
    </div>
    <NavLink to="/detect" className="btn-primary inline-flex items-center gap-2">{t("how.cta")} <ArrowRight size={16}/></NavLink>
  </div>;
}
