import { useEffect, useState } from "react";
import { NavLink } from "react-router-dom";
import { ArrowRight, BookOpen, Camera, ChevronRight, ClipboardCheck, FlaskConical, History, Leaf, Microscope, ScanLine, UserRound } from "lucide-react";
import type { User } from "firebase/auth";
import { CLASSES, CLASS_ORDER, DEPLOYMENT_INPUT_SPEC, getDashboardStats, percent, reviewFlags, type DashboardStats } from "@eggplant/shared";
import { ClassBadge, Empty, QuickCard, Stat } from "../components/ui";
import { serviceSummary, useService } from "../service";

export default function Dashboard({ user, onSignIn }: { user: User | null; onSignIn: () => void }) {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(Boolean(user));
  const [error, setError] = useState("");
  const service = useService();
  const status = serviceSummary(service);

  useEffect(() => {
    let active = true;
    if (!user) { setStats(null); setLoading(false); setError(""); return; }
    setLoading(true); setError("");
    getDashboardStats()
      .then(r => { if (active) setStats(r.stats); })
      .catch(e => { if (active) setError(e instanceof Error ? e.message : "Could not load dashboard statistics."); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [user?.uid]);

  const scans = stats?.recentScans || [];
  const total = stats?.totalScans ?? 0;
  const show = (v: number | undefined) => loading ? "…" : error || !user ? "—" : String(v ?? 0);

  return <div className="space-y-7">
    <section className="hero relative overflow-hidden rounded-[28px] bg-forest text-white p-7 md:p-10">
      <div className="absolute -right-10 -top-24 w-80 h-80 rounded-full border-[42px] border-white/5"/>
      <div className="absolute right-20 -bottom-36 w-72 h-72 rounded-full border-[34px] border-white/5"/>
      <div className="relative max-w-2xl">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs text-green-100 mb-5"><span>✦</span> EGGPLANT LEAF SCREENING · RESEARCH PROTOTYPE</div>
        <h1 className="text-3xl md:text-[44px] leading-tight font-extrabold">{user?.displayName ? `Welcome, ${user.displayName.split(" ")[0]}.` : "Check an eggplant leaf"}<br/><span className="text-[#9be0ae]">from a field photo.</span></h1>
        <p className="text-green-100/80 mt-4 max-w-lg leading-7">Three deep-learning models screen one leaf photo for <strong className="text-white">Healthy</strong>, <strong className="text-white">Fungal leaf disease</strong> or <strong className="text-white">Mosaic Virus</strong> and show how sure each model is.</p>
        <div className="flex flex-wrap gap-3 mt-7">
          <NavLink to="/detect" className="inline-flex items-center gap-2 bg-white text-forest rounded-xl px-5 py-3 font-bold text-sm hover:bg-green-50">Analyze a leaf <ChevronRight size={17}/></NavLink>
          <NavLink to="/model" className="inline-flex items-center gap-2 bg-white/10 border border-white/20 text-white rounded-xl px-5 py-3 font-bold text-sm hover:bg-white/15">About the model <ArrowRight size={16}/></NavLink>
        </div>
      </div>
      <div className="absolute right-10 bottom-0 hidden xl:block opacity-90"><Leaf size={170} strokeWidth={.7}/></div>
    </section>

    {!user && <section className="panel p-5 flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center"><UserRound/></div>
      <div className="flex-1"><h2 className="font-bold">Sign in to analyze and save scans</h2><p className="text-sm text-slate-500 mt-1">You can read the disease guide and model information without an account.</p></div>
      <button className="btn-primary" onClick={onSignIn}>Sign in</button>
    </section>}

    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <Stat icon={<ScanLine/>} label="Total scans" value={show(stats?.totalScans)} note="Your saved scan records"/>
      <Stat icon={<Leaf/>} label="Healthy" value={show(stats?.classCounts.healthy)} note="Predicted Healthy"/>
      <Stat icon={<History/>} label="Fungal / Mosaic" value={loading ? "…" : error || !user ? "—" : String((stats?.classCounts.fungal ?? 0) + (stats?.classCounts.mosaic_virus ?? 0))} note="Predicted disease — confirm with an expert"/>
      <Stat icon={<FlaskConical/>} label="AI service" value={status.tone === "good" ? "Ready" : status.tone === "bad" ? "Offline" : "Setup"} note={status.text}/>
    </div>
    {error && <div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-800 p-4 text-sm">{error}</div>}

    <div className="grid xl:grid-cols-[1.35fr_.85fr] gap-5">
      <section className="panel p-6">
        <div className="flex items-center justify-between gap-3"><div><h2 className="font-bold text-lg">Recent scans</h2><p className="text-xs text-slate-400 mt-1">Your latest saved screenings</p></div><NavLink to="/history" className="text-sm font-bold text-leaf">View all <ChevronRight className="inline" size={15}/></NavLink></div>
        {loading ? <div className="py-10 text-center text-sm text-slate-400">Loading your scans…</div> : scans.length ? <div className="space-y-3 mt-5">{scans.map(s => {
          const flags = reviewFlags(s);
          return <div key={s.id} className="flex items-center gap-3 border-b border-slate-100 pb-3 last:border-0">
            <div className="flex-1 min-w-0"><ClassBadge classId={s.classId}/><div className="text-xs text-slate-400 mt-1.5">{new Date(s.createdAt).toLocaleString()}{flags.length ? ` · ${flags.map(f => f.label).join(", ")}` : ""}</div></div>
            <div className="text-sm font-bold text-forest">{percent(s.confidence)}</div>
          </div>;
        })}</div> : <Empty icon={<History/>} title={user ? "No scans yet" : "Sign in to see your scans"} text={user ? "Start by uploading a clear eggplant leaf photo." : "Your saved scan history will appear here after sign in."}/>}
      </section>

      <section className="panel p-6">
        <div className="flex items-center gap-2"><div className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center"><ClipboardCheck size={18}/></div><h2 className="font-bold">Your results by class</h2></div>
        {user && !loading && !error && total > 0 ? <div className="space-y-4 mt-5">{CLASS_ORDER.map(id => {
          const n = stats?.classCounts[id] ?? 0;
          return <div key={id}><div className="flex justify-between text-sm mb-1"><span>{CLASSES[id].label}</span><span className="font-bold">{n} <span className="text-xs text-slate-400 font-normal">({percent(n / total)})</span></span></div>
            <div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className={`h-full rounded-full bar-${CLASSES[id].tone}`} style={{ width: `${(n / total) * 100}%` }}/></div></div>;
        })}<p className="text-[11px] text-slate-400">Counts of model predictions, not confirmed diagnoses.</p></div>
          : <div className="space-y-4 mt-5">{DEPLOYMENT_INPUT_SPEC.tips.slice(0, 3).map(t => <div className="flex gap-3" key={t.title}><span className="w-8 h-8 shrink-0 rounded-xl bg-[#edf6ef] text-leaf grid place-items-center"><Camera size={16}/></span><div><div className="text-sm font-semibold">{t.title}</div><p className="text-xs text-slate-400 mt-1 leading-5">{t.text}</p></div></div>)}</div>}
      </section>
    </div>

    <section className="grid md:grid-cols-3 gap-4">
      <QuickCard icon={<ScanLine/>} title="Analyze a leaf" text="Upload one leaf photo and see all three models' outputs." to="/detect"/>
      <QuickCard icon={<BookOpen/>} title="Disease guide" text="What each of the three study classes looks like — and what the model cannot detect." to="/library"/>
      <QuickCard icon={<Microscope/>} title="About the model" text="Ensemble design, model version, limitations and how your data is used." to="/model"/>
    </section>
  </div>;
}
