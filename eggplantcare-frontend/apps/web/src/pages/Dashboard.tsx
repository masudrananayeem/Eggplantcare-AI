import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { ArrowRight, BookOpen, Camera, ChevronRight, ClipboardCheck, FlaskConical, History, Leaf, Microscope, ScanLine, UserRound } from "lucide-react";
import type { User } from "firebase/auth";
import { CLASS_ORDER, getDashboardStats, modelTitle, reviewFlags, type DashboardStats } from "@eggplant/shared";
import { ClassBadge, Empty, QuickCard, Stat, useFlagText } from "../components/ui";
import { serviceSummary, useService } from "../service";
import { useI18n } from "../i18n";

export default function Dashboard({ user, onSignIn }: { user: User | null; onSignIn: () => void }) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(Boolean(user));
  const [error, setError] = useState("");
  const service = useService();
  const status = serviceSummary(service);
  const { t, pct, num, date, th } = useI18n();
  const flagText = useFlagText();

  useEffect(() => {
    let active = true;
    if (!user) { setStats(null); setLoading(false); setError(""); return; }
    setLoading(true); setError("");
    getDashboardStats()
      .then(r => { if (active) setStats(r.stats); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : t("dash.statsError")); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const scans = stats?.recentScans || [];
  const total = stats?.totalScans ?? 0;
  const show = (v: number | undefined) => loading ? "…" : error || !user ? "—" : num(v ?? 0);
  const firstName = user?.displayName?.split(" ")[0];

  return <div className="space-y-7">
    <section className="hero relative overflow-hidden rounded-[28px] bg-forest text-white p-7 md:p-10">
      <div className="absolute -right-10 -top-24 w-80 h-80 rounded-full border-[42px] border-white/5"/>
      <div className="absolute right-20 -bottom-36 w-72 h-72 rounded-full border-[34px] border-white/5"/>
      <div className="relative max-w-2xl">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs text-green-100 mb-5"><span>✦</span> {t("dash.badge")}</div>
        <h1 className="text-3xl md:text-[44px] leading-tight font-extrabold">{firstName ? t("dash.welcome", { name: firstName }) : t("dash.titleA")}<br/><span className="text-[#9be0ae]">{t("dash.titleB")}</span></h1>
        <p className="text-green-100/80 mt-4 max-w-lg leading-7">{t("dash.lead")}</p>
        <NavLink to="/model" className="hero-model-chip mt-6">
          <span className={`status-led status-${status.tone}`}/>
          <span className="opacity-70">{t("dash.activeModel")}:</span>
          <strong className="truncate">{service.model?.active ? modelTitle(service.model.active) : service.model?.info?.bundleId || t("dash.noActiveModel")}</strong>
        </NavLink>
        <div className="flex flex-wrap gap-3 mt-6">
          <NavLink to="/detect" className="inline-flex items-center gap-2 bg-white text-forest rounded-xl px-5 py-3 font-bold text-sm hover:bg-green-50">{t("dash.cta")} <ChevronRight size={17}/></NavLink>
          <NavLink to="/model" className="inline-flex items-center gap-2 bg-white/10 border border-white/20 text-white rounded-xl px-5 py-3 font-bold text-sm hover:bg-white/15">{t("dash.about")} <ArrowRight size={16}/></NavLink>
        </div>
      </div>
      <div className="absolute right-10 bottom-0 hidden xl:block opacity-90"><Leaf size={170} strokeWidth={.7}/></div>
    </section>

    {!user && <section className="panel p-5 flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center"><UserRound/></div>
      <div className="flex-1"><h2 className="font-bold">{t("dash.signInTitle")}</h2><p className="text-sm text-slate-500 mt-1">{t("dash.signInText")}</p></div>
      <button className="btn-primary" onClick={onSignIn}>{t("header.signIn")}</button>
    </section>}

    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <Stat icon={<ScanLine/>} label={t("dash.total")} value={show(stats?.totalScans)} note={t("dash.totalNote")}/>
      <Stat icon={<Leaf/>} label={th.classes.healthy.label} value={show(stats?.classCounts.healthy)} note={t("dash.healthyNote")}/>
      <Stat icon={<History/>} label={t("dash.disease")} value={loading ? "…" : error || !user ? "—" : num((stats?.classCounts.fungal ?? 0) + (stats?.classCounts.mosaic_virus ?? 0))} note={t("dash.diseaseNote")}/>
      <Stat icon={<FlaskConical/>} label={t("dash.ai")} value={status.tone === "good" ? t("dash.ready") : status.tone === "bad" ? t("dash.offline") : t("dash.setup")} note={t(status.key)}/>
    </div>
    {error && <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-800 p-4 text-sm">{error}</div>}

    <div className="grid xl:grid-cols-[1.35fr_.85fr] gap-5">
      <section className="panel p-6">
        <div className="flex items-center justify-between gap-3"><div><h2 className="font-bold text-lg">{t("dash.recent")}</h2><p className="text-xs text-slate-400 mt-1">{t("dash.recentNote")}</p></div><NavLink to="/history" className="text-sm font-bold text-leaf">{t("dash.viewAll")} <ChevronRight className="inline" size={15}/></NavLink></div>
        {loading ? <div className="py-10 text-center text-sm text-slate-400">{t("dash.loadingScans")}</div> : scans.length ? <div className="space-y-3 mt-5">{scans.map(s => {
          const flags = reviewFlags(s);
          return <div key={s.id} className="flex items-center gap-3 border-b border-slate-100 pb-3 last:border-0">
            <div className="flex-1 min-w-0"><ClassBadge classId={s.classId}/><div className="text-xs text-slate-400 mt-1.5">{date(s.createdAt)}{flags.length ? ` · ${flags.map(f => flagText(f).label).join(", ")}` : ""}</div></div>
            <div className="text-sm font-bold text-forest">{pct(s.confidence)}</div>
          </div>;
        })}</div> : <Empty icon={<History/>} title={user ? t("dash.noScans") : t("dash.signInScans")} text={user ? t("dash.noScansText") : t("dash.signInScansText")}/>}
      </section>

      <section className="panel p-6">
        <div className="flex items-center gap-2"><div className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center"><ClipboardCheck size={18}/></div><h2 className="font-bold">{user && total > 0 ? t("dash.byClass") : t("detect.howTitle")}</h2></div>
        {user && !loading && !error && total > 0 ? <div className="space-y-4 mt-5">{CLASS_ORDER.map(id => {
          const n = stats?.classCounts[id] ?? 0;
          return <div key={id}><div className="flex justify-between text-sm mb-1"><span>{th.classes[id].label}</span><span className="font-bold">{num(n)} <span className="text-xs text-slate-400 font-normal">({pct(n / total)})</span></span></div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className={`h-full rounded-full bar-${th.classes[id].tone}`} style={{ width: `${(n / total) * 100}%` }}/></div></div>;
        })}<p className="text-[11px] text-slate-400">{t("dash.byClassNote")}</p></div>
          : <div className="space-y-4 mt-5">{th.tips.slice(0, 3).map(tip => <div className="flex gap-3" key={tip.title}><span className="w-8 h-8 shrink-0 rounded-xl bg-[#edf6ef] text-leaf grid place-items-center"><Camera size={16}/></span><div><div className="text-sm font-semibold">{tip.title}</div><p className="text-xs text-slate-400 mt-1 leading-5">{tip.text}</p></div></div>)}</div>}
      </section>
    </div>

    <section className="grid md:grid-cols-3 gap-4">
      <QuickCard icon={<ScanLine/>} title={t("dash.q1t")} text={t("dash.q1")} to="/detect" cta={t("open")}/>
      <QuickCard icon={<BookOpen/>} title={t("dash.q2t")} text={t("dash.q2")} to="/library" cta={t("open")}/>
      <QuickCard icon={<Microscope/>} title={t("dash.q3t")} text={t("dash.q3")} to="/model" cta={t("open")}/>
    </section>
  </div>;
}
