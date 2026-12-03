import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { AlertTriangle, ArrowRight, FlaskConical, Info } from "lucide-react";
import { classTone, REVIEW_RULES, type ReviewFlag } from "@eggplant/shared";
import { useI18n, type MessageKey } from "../i18n";

export function Field({ label, value, onChange, type = "text", placeholder = "", required = false, maxLength, autoComplete }: {
  label: string; value: string; onChange: (v: string) => void; type?: string; placeholder?: string;
  required?: boolean; maxLength?: number; autoComplete?: string;
}) {
  return <label className="block text-sm font-semibold">
    {label}{required && <span className="text-rose-500"> *</span>}
    <input className="field mt-1.5" type={type} required={required} minLength={type === "password" ? 6 : undefined}
      maxLength={maxLength} autoComplete={autoComplete} value={value} onChange={e => onChange(e.target.value)} placeholder={placeholder}/>
  </label>;
}

export function PageHeading({ eyebrow, title, text, children }: { eyebrow?: string; title: string; text?: ReactNode; children?: ReactNode }) {
  return <div className="flex flex-wrap justify-between items-end gap-3">
    <div className="max-w-3xl">
      {eyebrow && <div className="text-xs uppercase tracking-widest text-leaf font-bold">{eyebrow}</div>}
      <h1 className="text-3xl font-extrabold mt-2">{title}</h1>
      {text && <p className="text-slate-500 mt-2 leading-7">{text}</p>}
    </div>
    {children}
  </div>;
}

export function Stat({ icon, label, value, note }: { icon: ReactNode; label: string; value: string; note: string }) {
  return <div className="panel p-5">
    <div className="flex justify-between"><span className="text-sm text-slate-500">{label}</span><span className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center">{icon}</span></div>
    <div className="text-3xl font-extrabold font-display mt-3">{value}</div>
    <div className="text-xs text-slate-400 mt-1">{note}</div>
  </div>;
}

export function Empty({ icon, title, text }: { icon: ReactNode; title: string; text: string }) {
  return <div className="py-10 text-center">
    <div className="w-12 h-12 rounded-2xl bg-mint text-forest grid place-items-center mx-auto">{icon}</div>
    <div className="font-bold mt-3">{title}</div>
    <p className="text-sm text-slate-400 mt-1">{text}</p>
  </div>;
}

export function QuickCard({ icon, title, text, to, cta }: { icon: ReactNode; title: string; text: string; to: string; cta?: string }) {
  return <NavLink to={to} className="panel p-5 hover:-translate-y-1 hover:shadow-lg transition block">
    <div className="w-10 h-10 rounded-xl bg-mint text-forest grid place-items-center">{icon}</div>
    <h3 className="font-bold mt-4">{title}</h3>
    <p className="text-sm text-slate-500 mt-2 leading-6">{text}</p>
    <span className="inline-flex items-center gap-1 text-sm font-bold text-leaf mt-4">{cta ?? "Open"} <ArrowRight size={15}/></span>
  </NavLink>;
}

export function ClassBadge({ classId, size = "sm" }: { classId: string; size?: "sm" | "lg" }) {
  const { th } = useI18n();
  const label = (th.classes as Record<string, { label: string }>)[classId]?.label || classId;
  return <span className={`class-badge tone-${classTone(classId)} ${size === "lg" ? "class-badge-lg" : ""}`}>
    <span className="class-dot"/>{label}
  </span>;
}

export function ProbabilityBar({ label, value, highlight = false }: { label: string; value: number | null; highlight?: boolean }) {
  const { pct } = useI18n();
  const width = value === null ? 0 : Math.max(0, Math.min(100, value * 100));
  return <div>
    <div className="flex justify-between text-xs mb-1"><span className={highlight ? "font-bold text-forest" : "text-slate-600"}>{label}</span><span className={highlight ? "font-bold text-forest" : "text-slate-500"}>{pct(value, 1)}</span></div>
    <div className="h-2.5 bg-slate-100 rounded-full overflow-hidden" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(width)}>
      <div className={`h-full rounded-full ${highlight ? "bg-forest" : "bg-[#9cc9a9]"}`} style={{ width: `${width}%` }}/>
    </div>
  </div>;
}

/** Localized label + explanation for a review flag. */
export function useFlagText() {
  const { t, pct } = useI18n();
  return (f: ReviewFlag) => ({
    label: t(`flag.${f.id}` as MessageKey),
    detail: t(`flag.${f.id}.detail` as MessageKey, { pct: pct(REVIEW_RULES.lowTopProbability) })
  });
}

export function FlagChips({ flags, detailed = false }: { flags: ReviewFlag[]; detailed?: boolean }) {
  const text = useFlagText();
  if (!flags.length) return null;
  if (detailed) return <ul className="space-y-1.5">{flags.map(f => <li key={f.id} className={`flag-row ${f.id === "test_model" ? "flag-danger" : ""}`}>
    {f.id === "test_model" ? <FlaskConical size={14}/> : <AlertTriangle size={14}/>}<span><strong>{text(f).label}</strong> — {text(f).detail}</span>
  </li>)}</ul>;
  return <div className="flex flex-wrap gap-2">{flags.map(f =>
    <span key={f.id} title={text(f).detail} className={`flag-chip ${f.id === "test_model" ? "flag-danger" : ""}`}>
      {f.id === "test_model" ? <FlaskConical size={13}/> : <AlertTriangle size={13}/>}{text(f).label}
    </span>)}
  </div>;
}

export function Notice({ tone = "info", children }: { tone?: "info" | "warn" | "danger"; children: ReactNode }) {
  const styles = tone === "danger" ? "bg-rose-50 border-rose-200 text-rose-800" : tone === "warn" ? "bg-amber-50 border-amber-200 text-amber-800" : "bg-[#eef6ef] border-[#d5e8da] text-[#2a5a3c]";
  return <div className={`rounded-2xl border p-4 text-sm leading-6 flex gap-3 ${styles}`}>
    {tone === "info" ? <Info size={18} className="shrink-0 mt-0.5"/> : <AlertTriangle size={18} className="shrink-0 mt-0.5"/>}
    <div>{children}</div>
  </div>;
}
