import { useEffect, useMemo, useState, type ChangeEvent, type ReactNode, type FormEvent } from "react";
import { NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Activity, BookOpen, CheckCircle2, ChevronRight, CircleHelp, Clock3, FileImage, FlaskConical, History, Home, Leaf, Menu, ScanLine, ShieldCheck, Sprout, UploadCloud, UserRound, X, PanelLeftClose, PanelLeftOpen, Search, Download, Save, Camera, Sun, Droplets, Bug, CircleCheck, ArrowRight, Settings2, Wheat, ClipboardCheck } from "lucide-react";
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, sendPasswordResetEmail, signOut, updateProfile, type User } from "firebase/auth";
import { auth, firebaseConfigured } from "@eggplant/shared";
import { analyzeLeaf, checkHealth, createUserProfile, getDashboardStats, getMyScansPage, getUserProfile, updateUserProfile, uploadProfilePhoto, type MyScanCursor } from "@eggplant/shared";
import type { ScanResult } from "@eggplant/shared";

const nav = [
  { to: "/", label: "Overview", icon: Home },
  { to: "/detect", label: "Disease detection", icon: ScanLine },
  { to: "/history", label: "Scan history", icon: History },
  { to: "/library", label: "Disease library", icon: BookOpen },
  { to: "/how-it-works", label: "How it works", icon: CircleHelp },
  { to: "/profile", label: "My profile", icon: UserRound }
];
const emptyProfile = { fullName: "", phone: "", location: "", farmSize: "", cropVariety: "", bio: "" };

function App() {
  const [user,setUser] = useState<User|null>(null);
  const [,setProfileRevision] = useState(0);
  const [authReady,setAuthReady] = useState(!firebaseConfigured);
  const [mobileOpen,setMobileOpen] = useState(false);
  const [sidebarExpanded,setSidebarExpanded] = useState(()=>{try{return localStorage.getItem("eggplantcare.sidebar")!=="collapsed"}catch{return true}});
  const [apiReady,setApiReady] = useState(false);
  const [aiConfigured,setAiConfigured] = useState(false);
  const [authOpen,setAuthOpen] = useState(false);
  const [authMode,setAuthMode] = useState<"signin"|"signup">("signin");
  const [authEmail,setAuthEmail] = useState("");
  const [authPassword,setAuthPassword] = useState("");
  const [confirmPassword,setConfirmPassword] = useState("");
  const [signup,setSignup] = useState(emptyProfile);
  const [authBusy,setAuthBusy] = useState(false);
  const [authError,setAuthError] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  useEffect(() => {
    checkHealth().then(r=>{setApiReady(r.ok);setAiConfigured(r.aiConfigured)}).catch(()=>{setApiReady(false);setAiConfigured(false)});
    if (auth) return onAuthStateChanged(auth,u=>{setUser(u);setAuthReady(true)});
  },[]);
  useEffect(()=>{try{localStorage.setItem("eggplantcare.sidebar",sidebarExpanded?"expanded":"collapsed")}catch{}},[sidebarExpanded]);
  useEffect(()=>{const onKey=(e:KeyboardEvent)=>{if(e.key==="Escape"){setMobileOpen(false);setAuthOpen(false)}};window.addEventListener("keydown",onKey);return()=>window.removeEventListener("keydown",onKey)},[]);
  const pageTitle = nav.find(n=>n.to===location.pathname)?.label || "Your plant health workspace";
  if (!authReady) return <div className="min-h-screen grid place-items-center text-forest">Loading EggplantCare AI…</div>;
  const openAuth = (mode:"signin"|"signup") => { setAuthMode(mode); setAuthError(""); setAuthOpen(true); };
  const submitAuth = async (e:FormEvent) => {
    e.preventDefault(); setAuthError("");
    if (authMode==="signup" && authPassword!==confirmPassword) { setAuthError("Passwords do not match."); return; }
    if (!auth) { setAuthError("Firebase is not configured yet. Add your Firebase settings in frontend/.env to enable accounts."); return; }
    setAuthBusy(true);
    try {
      if (authMode === "signin") await signInWithEmailAndPassword(auth,authEmail,authPassword);
      else {
        const credential = await createUserWithEmailAndPassword(auth,authEmail,authPassword);
        if (signup.fullName.trim()) await updateProfile(credential.user,{displayName:signup.fullName.trim()});
        await createUserProfile(credential.user,signup);
      }
      setAuthOpen(false); setAuthEmail(""); setAuthPassword(""); setConfirmPassword(""); setSignup(emptyProfile);
    } catch(err) { const detail=err instanceof Error?err.message:"Authentication failed."; setAuthError(auth?.currentUser && authMode==="signup" ? `Account created, but profile setup needs attention. Open My Profile and save your details again. (${detail})` : detail); }
    finally { setAuthBusy(false); }
  };
  return <div className="min-h-screen bg-[#f5f8f5]">
    <aside className={`app-sidebar fixed z-40 inset-y-0 left-0 bg-white border-r border-[#e8eee9] px-3 py-5 flex flex-col transition-all duration-300 ${sidebarExpanded?"w-[260px]":"w-[84px]"} ${mobileOpen?"translate-x-0":"-translate-x-full lg:translate-x-0"}`}>
      <div className={`flex items-center gap-3 px-2 mb-8 min-h-[48px] ${sidebarExpanded?"":"justify-center"}`}>
        <div className="w-11 h-11 shrink-0 rounded-2xl bg-forest text-white grid place-items-center shadow-lg shadow-green-900/10"><Sprout size={24}/></div>
        {sidebarExpanded&&<div className="min-w-0"><div className="font-display font-extrabold text-[17px] text-forest">EggplantCare</div><div className="text-[10px] tracking-[.18em] text-leaf font-bold">AI CROP HEALTH</div></div>}
        <button className="ml-auto hidden lg:grid place-items-center w-8 h-8 rounded-lg text-slate-400 hover:bg-mint hover:text-forest" onClick={()=>setSidebarExpanded(v=>!v)} title={sidebarExpanded?"Collapse sidebar":"Expand sidebar"}>{sidebarExpanded?<PanelLeftClose size={19}/>:<PanelLeftOpen size={19}/>}</button>
        <button aria-label="Close navigation menu" className="ml-auto lg:hidden text-slate-400" onClick={()=>setMobileOpen(false)}><X/></button>
      </div>
      {sidebarExpanded&&<div className="text-[10px] uppercase tracking-[.18em] text-slate-400 font-bold px-3 mb-3">Workspace</div>}
      <nav className="space-y-1">{nav.map(n=><NavLink key={n.to} to={n.to} end={n.to==="/"} title={!sidebarExpanded?n.label:undefined} className={({isActive})=>`sidebar-link ${!sidebarExpanded?"sidebar-collapsed":""} ${isActive?"active":""}`} onClick={()=>setMobileOpen(false)}><n.icon size={19}/>{sidebarExpanded&&<span>{n.label}</span>}</NavLink>)}</nav>
      {sidebarExpanded&&<div className="mt-8 text-[10px] uppercase tracking-[.18em] text-slate-400 font-bold px-3 mb-3">Your workspace</div>}
      <button onClick={()=>{navigate("/profile");setMobileOpen(false)}} title={!sidebarExpanded?"Profile settings":undefined} className={`sidebar-link ${!sidebarExpanded?"sidebar-collapsed":""}`}><Settings2 size={19}/>{sidebarExpanded&&<span>Profile settings</span>}</button>
      <div className="mt-auto rounded-2xl bg-[#f0f7f1] p-3"><div className={`flex items-center gap-2 text-forest font-bold text-sm ${!sidebarExpanded?"justify-center":""}`}><ShieldCheck size={18}/>{sidebarExpanded&&"Responsible AI"}</div>{sidebarExpanded&&<p className="text-xs text-slate-500 leading-5 mt-2">Screening support only. Confirm uncertain symptoms with an agricultural expert.</p>}</div>
    </aside>
    {mobileOpen&&<div className="fixed inset-0 bg-black/35 z-30 lg:hidden" onClick={()=>setMobileOpen(false)}/>}
    <main className={`min-h-screen transition-[margin] duration-300 ${sidebarExpanded?"lg:ml-[260px]":"lg:ml-[84px]"}`}>
      <header className="h-[76px] bg-white/90 backdrop-blur border-b border-[#e8eee9] sticky top-0 z-20 flex items-center justify-between px-4 md:px-8">
        <div className="flex items-center gap-3"><button aria-label="Open navigation menu" className="lg:hidden text-forest" onClick={()=>setMobileOpen(true)}><Menu/></button><button className="hidden lg:grid w-9 h-9 place-items-center rounded-xl text-slate-500 hover:bg-mint" onClick={()=>setSidebarExpanded(v=>!v)} title={sidebarExpanded?"Collapse menu":"Expand menu"}>{sidebarExpanded?<PanelLeftClose size={19}/>:<PanelLeftOpen size={19}/>}</button><div><div className="text-[11px] text-slate-400">EggplantCare AI <span className="mx-1">/</span> Workspace</div><div className="font-display font-bold text-lg leading-6">{pageTitle}</div></div></div>
        <div className="flex items-center gap-2 md:gap-3"><span className={`hidden sm:flex items-center gap-2 text-xs font-semibold ${apiReady&&aiConfigured?"text-leaf":"text-amber-600"}`}><span className={`w-2 h-2 rounded-full ${apiReady&&aiConfigured?"bg-leaf":"bg-amber-400"}`}/>{!apiReady?"API offline":aiConfigured?"API online · AI configured":"API online · AI not configured"}</span><button className="text-xs sm:text-sm font-bold text-forest border border-[#dce9df] rounded-xl px-3 py-2 hover:bg-mint" onClick={async()=>{if(user&&auth)await signOut(auth);else openAuth("signin")}}>{user?"Sign out":"Sign in"}</button><button onClick={()=>navigate("/profile")} title="Open profile" className="w-10 h-10 rounded-full bg-mint text-forest grid place-items-center font-bold overflow-hidden">{user?.photoURL?<img src={user.photoURL} alt="Profile" className="w-full h-full object-cover"/>:user?.displayName?.[0]?.toUpperCase()||user?.email?.[0]?.toUpperCase()||"G"}</button></div>
      </header>
      <div className="max-w-[1500px] mx-auto p-4 md:p-8"><Routes>
        <Route path="/" element={<Dashboard user={user} aiConfigured={aiConfigured}/>}/>
        <Route path="/detect" element={<Detect user={user} onSignIn={()=>openAuth("signin")}/>}/>
        <Route path="/history" element={<HistoryPage user={user}/>}/>
        <Route path="/library" element={<Library/>}/>
        <Route path="/how-it-works" element={<HowItWorks/>}/>
        <Route path="/profile" element={<ProfilePage user={user} onProfileUpdate={()=>setProfileRevision(v=>v+1)}/>}/><Route path="*" element={<NotFound/>}/>
      </Routes>
      <footer className="text-xs text-slate-400 border-t border-slate-200 mt-12 pt-5 flex flex-wrap justify-between gap-2"><span>© 2026 EggplantCare AI</span><span>AI-assisted screening · Not a substitute for expert diagnosis</span></footer>
      </div>
      {authOpen&&<div className="fixed inset-0 z-50 bg-[#102319]/60 backdrop-blur-sm grid place-items-center p-3 overflow-y-auto" onClick={()=>setAuthOpen(false)}><div role="dialog" aria-modal="true" aria-labelledby="account-dialog-title" className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-6 md:p-8 my-auto" onClick={e=>e.stopPropagation()}>
        <div className="flex items-center justify-between"><div className="flex items-center gap-3"><div className="w-12 h-12 rounded-2xl bg-mint text-forest grid place-items-center"><Sprout/></div><div><div className="font-extrabold text-lg">EggplantCare AI</div><div className="text-xs text-slate-400">Your crop health workspace</div></div></div><button type="button" aria-label="Close account dialog" onClick={()=>setAuthOpen(false)} className="text-slate-400 hover:text-slate-700"><X/></button></div>
        <h2 id="account-dialog-title" className="font-extrabold text-2xl mt-6">{authMode==="signin"?"Welcome back":"Create your grower account"}</h2><p className="text-sm text-slate-500 mt-2">{authMode==="signin"?"Sign in to view saved scans and your farm profile.":"Add a few details to personalize your crop health workspace."}</p>
        <form className="mt-5 space-y-4" onSubmit={submitAuth}>
          {authMode==="signup"&&<div className="grid sm:grid-cols-2 gap-3"><Field label="Full name" value={signup.fullName} onChange={v=>setSignup(p=>({...p,fullName:v}))} placeholder="Your name" required/><Field label="Phone number" value={signup.phone} onChange={v=>setSignup(p=>({...p,phone:v}))} placeholder="+880 1XXXXXXXXX"/><Field label="District / Location" value={signup.location} onChange={v=>setSignup(p=>({...p,location:v}))} placeholder="e.g. Gazipur, Bangladesh"/><Field label="Farm size" value={signup.farmSize} onChange={v=>setSignup(p=>({...p,farmSize:v}))} placeholder="e.g. 20 decimals / 0.2 acre"/><Field label="Eggplant variety" value={signup.cropVariety} onChange={v=>setSignup(p=>({...p,cropVariety:v}))} placeholder="e.g. BARI Begun-8"/><div className="sm:col-span-2"><label className="block text-sm font-semibold mb-1.5">About your farm (optional)</label><textarea className="field min-h-[76px]" value={signup.bio} onChange={e=>setSignup(p=>({...p,bio:e.target.value}))} placeholder="Tell us about your farm or growing goals…"/></div></div>}
          <Field label="Email address" value={authEmail} onChange={setAuthEmail} type="email" placeholder="you@example.com" required/><Field label="Password" value={authPassword} onChange={setAuthPassword} type="password" placeholder={authMode==="signup"?"At least 6 characters":"Your password"} required/>
          {authMode==="signup"&&<Field label="Confirm password" value={confirmPassword} onChange={setConfirmPassword} type="password" placeholder="Re-enter your password" required/>}
          {authMode==="signin"&&<button type="button" className="text-sm text-leaf font-bold" onClick={async()=>{if(!auth||!authEmail.trim()){setAuthError("Enter your email address first.");return;}try{await sendPasswordResetEmail(auth,authEmail.trim());setAuthError("Password reset email sent. Check your inbox.");}catch(e){setAuthError(e instanceof Error?e.message:"Could not send reset email.");}}}>Forgot password?</button>}
          {authError&&<p className="text-sm text-rose-700 bg-rose-50 rounded-xl p-3">{authError}</p>}
          <button disabled={authBusy} className="btn-primary w-full mt-1">{authBusy?"Please wait…":authMode==="signin"?"Sign in to workspace":"Create my account"}</button>
        </form>
        <p className="text-sm text-slate-500 text-center mt-5">{authMode==="signin"?"New to EggplantCare?":"Already have an account?"} <button className="text-leaf font-bold" onClick={()=>{setAuthMode(authMode==="signin"?"signup":"signin");setAuthError("")}}>{authMode==="signin"?"Create account":"Sign in"}</button></p>
        <p className="text-xs text-slate-400 mt-4 text-center">Your credentials are handled by Firebase Authentication. Profile details are saved to your private account record.</p>
      </div></div>}
    </main>
  </div>;
}

function Field({label,value,onChange,type="text",placeholder="",required=false}:{label:string;value:string;onChange:(v:string)=>void;type?:string;placeholder?:string;required?:boolean}){return <label className="block text-sm font-semibold">{label}{required&&<span className="text-rose-500"> *</span>}<input className="field mt-1.5" type={type} required={required} minLength={type==="password"?6:undefined} value={value} onChange={e=>onChange(e.target.value)} placeholder={placeholder}/></label>}

function Dashboard({user,aiConfigured}:{user:User|null;aiConfigured:boolean}) {
  const [stats,setStats]=useState<Awaited<ReturnType<typeof getDashboardStats>>["stats"]|null>(null);
  const [loading,setLoading]=useState(Boolean(user));
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    if(!user){setStats(null);setLoading(false);setError("");return;}
    setLoading(true);setError("");
    getDashboardStats().then(r=>{if(active)setStats(r.stats)}).catch(e=>{if(active)setError(e instanceof Error?e.message:"Could not load dashboard statistics.")}).finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[user?.uid]);
  const scans=stats?.recentScans||[];
  const healthy=stats?.healthyScans||0;
  const diseased=stats?.diseaseScans||0;
  return <div className="space-y-7">
    <section className="hero relative overflow-hidden rounded-[28px] bg-forest text-white p-7 md:p-10"><div className="absolute -right-10 -top-24 w-80 h-80 rounded-full border-[42px] border-white/5"/><div className="absolute right-20 -bottom-36 w-72 h-72 rounded-full border-[34px] border-white/5"/><div className="relative max-w-2xl"><div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs text-green-100 mb-5"><span>✦</span> SMART CROP HEALTH ASSISTANT</div><h1 className="text-3xl md:text-[44px] leading-tight font-extrabold">{user?.displayName?`Welcome, ${user.displayName.split(" ")[0]}.`:"Healthier eggplants"}<br/><span className="text-[#9be0ae]">start with one scan.</span></h1><p className="text-green-100/80 mt-4 max-w-lg leading-7">Check visible leaf symptoms, keep your scan history organized and learn practical crop-care basics in one workspace.</p><div className="flex flex-wrap gap-3 mt-7"><NavLink to="/detect" className="inline-flex items-center gap-2 bg-white text-forest rounded-xl px-5 py-3 font-bold text-sm hover:bg-green-50">Analyze a leaf <ChevronRight size={17}/></NavLink><NavLink to="/how-it-works" className="inline-flex items-center gap-2 bg-white/10 border border-white/20 text-white rounded-xl px-5 py-3 font-bold text-sm hover:bg-white/15">How it works <ArrowRight size={16}/></NavLink></div></div><div className="absolute right-10 bottom-0 hidden xl:block opacity-90"><Leaf size={170} strokeWidth={.7}/></div></section>
    {!user&&<section className="panel p-5 flex flex-col sm:flex-row sm:items-center gap-4"><div className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center"><UserRound/></div><div className="flex-1"><h2 className="font-bold">Sign in to save your farm workspace</h2><p className="text-sm text-slate-500 mt-1">You can explore the library and instructions now. Sign in to save scans and profile information.</p></div><span className="text-sm text-slate-500">Use Sign in above</span></section>}
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4"><Stat icon={<ScanLine/>} label="Total scans" value={loading?"…":error?"—":user?(stats?.totalScans??0).toString():"—"} note="Your saved scan records"/><Stat icon={<CheckCircle2/>} label="Healthy results" value={loading?"…":error?"—":user?healthy.toString():"—"} note="Based on completed scans"/><Stat icon={<Activity/>} label="Other results" value={loading?"…":error?"—":user?diseased.toString():"—"} note="Review with an expert"/><Stat icon={<FlaskConical/>} label="AI service" value={aiConfigured?"Configured":"Setup needed"} note={aiConfigured?"Endpoint set; test with a scan":"Model endpoint required"}/></div>
    {error&&<div className="rounded-xl border border-amber-200 bg-amber-50 text-amber-800 p-4 text-sm">{error} <NavLink className="font-bold underline" to="/history">Open scan history</NavLink></div>}
    <div className="grid xl:grid-cols-[1.35fr_.85fr] gap-5"><section className="panel p-6"><div className="flex items-center justify-between gap-3"><div><h2 className="font-bold text-lg">Recent activity</h2><p className="text-xs text-slate-400 mt-1">Your latest saved leaf screenings</p></div><NavLink to="/history" className="text-sm font-bold text-leaf">View all <ChevronRight className="inline" size={15}/></NavLink></div>{loading?<div className="py-10 text-center text-sm text-slate-400">Loading your scans…</div>:scans.length?<div className="space-y-3 mt-5">{scans.slice(0,4).map(s=><div key={s.id} className="flex items-center gap-3 border-b border-slate-100 pb-3 last:border-0"><div className="w-10 h-10 rounded-xl bg-mint text-forest grid place-items-center"><Leaf size={19}/></div><div className="flex-1 min-w-0"><div className="font-semibold text-sm truncate">{s.disease}</div><div className="text-xs text-slate-400">{new Date(s.createdAt).toLocaleString()}</div></div><div className="text-sm font-bold text-forest">{Math.round(s.confidence*100)}%</div></div>)}</div>:<Empty icon={<History/>} title={user?"No scans yet":"Sign in to see your scans"} text={user?"Start by uploading a clear eggplant leaf photo.":"Your saved scan history will appear here after sign in."}/>}</section>
      <section className="panel p-6"><div className="flex items-center gap-2"><div className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center"><ClipboardCheck size={18}/></div><h2 className="font-bold">Field checklist</h2></div><div className="space-y-4 mt-5">{[{i:<Sun size={17}/>,t:"Check leaves in daylight",d:"Natural light helps reveal true leaf color."},{i:<Droplets size={17}/>,t:"Check soil moisture",d:"Avoid both waterlogging and prolonged dryness."},{i:<Bug size={17}/>,t:"Inspect both leaf sides",d:"Look for pests, eggs and early symptoms."},{i:<Camera size={17}/>,t:"Take a clear photo",d:"Use one leaf, focus sharply and avoid shadows."}].map((x,i)=><div className="flex gap-3" key={i}><span className="w-8 h-8 shrink-0 rounded-xl bg-[#edf6ef] text-leaf grid place-items-center">{x.i}</span><div><div className="text-sm font-semibold">{x.t}</div><p className="text-xs text-slate-400 mt-1 leading-5">{x.d}</p></div></div>)}</div></section></div>
    <section className="grid md:grid-cols-3 gap-4"><QuickCard icon={<ScanLine/>} title="Run a new scan" text="Upload a leaf photo and get an AI screening result." to="/detect"/><QuickCard icon={<BookOpen/>} title="Explore disease library" text="Compare common visible symptoms and general care tips." to="/library"/><QuickCard icon={<UserRound/>} title="Complete your profile" text="Add farm location, crop variety and contact details." to="/profile"/></section>
  </div>;
}
function QuickCard({icon,title,text,to}:{icon:ReactNode;title:string;text:string;to:string}){return <NavLink to={to} className="panel p-5 hover:-translate-y-1 hover:shadow-lg transition block"><div className="w-10 h-10 rounded-xl bg-mint text-forest grid place-items-center">{icon}</div><h3 className="font-bold mt-4">{title}</h3><p className="text-sm text-slate-500 mt-2 leading-6">{text}</p><span className="inline-flex items-center gap-1 text-sm font-bold text-leaf mt-4">Open <ArrowRight size={15}/></span></NavLink>}
function Stat({icon,label,value,note}:{icon:ReactNode;label:string;value:string;note:string}){return <div className="panel p-5"><div className="flex justify-between"><span className="text-sm text-slate-500">{label}</span><span className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center">{icon}</span></div><div className="text-3xl font-extrabold font-display mt-3">{value}</div><div className="text-xs text-slate-400 mt-1">{note}</div></div>}
function Empty({icon,title,text}:{icon:ReactNode;title:string;text:string}){return <div className="py-10 text-center"><div className="w-12 h-12 rounded-2xl bg-mint text-forest grid place-items-center mx-auto">{icon}</div><div className="font-bold mt-3">{title}</div><p className="text-sm text-slate-400 mt-1">{text}</p></div>}

function Detect({user,onSignIn}:{user:User|null;onSignIn:()=>void}){
  const [file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState<ScanResult|null>(null);
  useEffect(()=>()=>{if(preview)URL.revokeObjectURL(preview)},[preview]);
  function choose(e:ChangeEvent<HTMLInputElement>){const f=e.target.files?.[0];e.currentTarget.value="";if(!f)return;setError("");setResult(null);if(!["image/jpeg","image/png","image/webp"].includes(f.type)){setError("Please choose a JPG, PNG or WebP image.");return;}if(f.size===0||f.size>8*1024*1024){setError("Image must be non-empty and smaller than 8 MB.");return;}setFile(f);setPreview(URL.createObjectURL(f));}
  async function submit(){if(!file)return;if(!user){setError("Please sign in before analyzing. Your scan will be saved to your account.");return;}setBusy(true);setError("");setResult(null);try{const r=await analyzeLeaf(file);setResult(r.result);}catch(e){setError(e instanceof Error?e.message:"Analysis failed. Please try again.");}finally{setBusy(false);}}
  return <div className="max-w-5xl mx-auto space-y-6"><div><div className="text-xs uppercase tracking-widest text-leaf font-bold">AI-powered screening</div><h1 className="text-3xl font-extrabold mt-2">Eggplant leaf detection</h1><p className="text-slate-500 mt-2">Upload one clear leaf photo. Your result is saved to your account when analysis succeeds.</p></div>
    <div className="grid lg:grid-cols-[1.25fr_.75fr] gap-5"><div className="panel p-5 md:p-7"><label className="block border-2 border-dashed border-[#cbdccd] hover:border-leaf rounded-2xl bg-[#f8fbf8] p-6 md:p-10 text-center cursor-pointer transition"><input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={choose}/>{preview?<img src={preview} alt="Selected eggplant leaf" className="max-h-72 mx-auto rounded-xl object-contain"/>:<><div className="w-16 h-16 rounded-2xl bg-mint text-forest grid place-items-center mx-auto"><UploadCloud size={30}/></div><div className="font-bold mt-4">Choose your leaf image</div><div className="text-sm text-slate-400 mt-2">Browse files · JPG, PNG, WebP · Max 8 MB</div></>}</label>
      {file&&<div className="flex items-center gap-3 bg-[#f5f8f5] rounded-xl p-3 mt-4"><FileImage className="text-leaf"/><div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{file.name}</div><div className="text-xs text-slate-400">{(file.size/1024/1024).toFixed(2)} MB</div></div><button onClick={()=>{setFile(null);setPreview("");setResult(null)}} className="text-sm text-rose-600 font-bold">Remove</button></div>}
      {error&&<div className="mt-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}{!user&&<button onClick={onSignIn} className="ml-2 underline font-bold">Sign in</button>}</div>}
      <button disabled={!file||busy} onClick={submit} className="btn-primary w-full mt-5 flex items-center justify-center gap-2">{busy?<><span className="animate-spin">◌</span> Analyzing image…</>:<><ScanLine size={18}/> Analyze leaf image</>}</button><p className="text-xs text-slate-400 text-center mt-3">Accepted formats: JPG, PNG, WebP. Maximum size: 8 MB.</p>
      </div><section className="panel p-6"><h2 className="font-bold text-lg">Photo quality tips</h2><div className="space-y-4 mt-5">{[{i:<Sun/>,t:"Use natural light",d:"Avoid harsh glare and deep shadows."},{i:<Camera/>,t:"Focus on one leaf",d:"Keep the full leaf visible and in focus."},{i:<Leaf/>,t:"Show symptoms clearly",d:"Capture spots, edges and discoloration."},{i:<Wheat/>,t:"Use a plain background",d:"Keep other leaves and objects out of frame."}].map((x,i)=><div className="flex gap-3" key={i}><div className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center shrink-0">{x.i}</div><div><div className="text-sm font-semibold">{x.t}</div><p className="text-xs text-slate-400 mt-1 leading-5">{x.d}</p></div></div>)}</div></section></div>
    {result&&<div className="panel p-6"><div className="flex items-center gap-2 text-leaf font-bold"><CheckCircle2/> Analysis complete</div><div className="grid md:grid-cols-[1fr_auto] gap-4 items-center mt-4"><div><div className="text-xs text-slate-400 uppercase tracking-wider">Predicted class</div><h2 className="text-2xl font-extrabold mt-1">{result.disease}</h2><p className="text-sm text-slate-500 mt-2">This is an AI screening estimate. Compare it with symptoms and local agricultural guidance.</p></div><div className="rounded-2xl bg-mint p-5 text-center"><div className="text-3xl font-extrabold text-forest">{Math.round(result.confidence*100)}%</div><div className="text-xs text-leaf font-bold">Model confidence</div></div></div>{result.topPredictions?.length>1&&<div className="mt-5"><h3 className="text-sm font-bold mb-3">Other model predictions</h3>{result.topPredictions.slice(0,3).map(p=><div className="mb-3" key={p.classId}><div className="flex justify-between text-xs mb-1"><span>{p.disease}</span><span>{Math.round(p.confidence*100)}%</span></div><div className="h-2 bg-slate-100 rounded-full overflow-hidden"><div className="h-full bg-leaf rounded-full" style={{width:`${Math.max(0,Math.min(100,p.confidence*100))}%`}}/></div></div>)}</div>}</div>}
    <div className="rounded-2xl bg-amber-50 border border-amber-100 p-4 text-sm text-amber-800"><strong>Important:</strong> This tool provides preliminary AI screening only. Predictions may be incorrect. Do not apply pesticides or make crop-management decisions based solely on this result.</div>
  </div>;
}

function HistoryPage({user}:{user:User|null}) {
  const [scans,setScans]=useState<ScanResult[]>([]);
  const [error,setError]=useState("");
  const [search,setSearch]=useState("");
  const [loading,setLoading]=useState(Boolean(user));
  const [cursor,setCursor]=useState<MyScanCursor|null>(null);
  const [cursorHistory,setCursorHistory]=useState<MyScanCursor[]>([]);
  const [hasMore,setHasMore]=useState(false);
  useEffect(()=>{
    let active=true;
    setScans([]);setCursor(null);setCursorHistory([]);setHasMore(false);
    if(!user){setLoading(false);setError("");return;}
    setLoading(true);setError("");
    getMyScansPage().then(r=>{if(active){setScans(r.scans);setCursor(r.nextCursor);setHasMore(Boolean(r.nextCursor));}})
      .catch(e=>{if(active)setError(e instanceof Error?e.message:"Could not load scans.")})
      .finally(()=>{if(active)setLoading(false)});
    return()=>{active=false};
  },[user?.uid]);
  async function changePage(nextCursor?:MyScanCursor){
    if(loading)return;
    setLoading(true);setError("");
    try{
      const page=await getMyScansPage(nextCursor);
      if(auth?.currentUser?.uid!==user?.uid)return;
      setScans(page.scans);setCursor(page.nextCursor);setHasMore(Boolean(page.nextCursor));
    }catch(e){setError(e instanceof Error?e.message:"Could not load scans.");}
    finally{setLoading(false);}
  }
  const filtered=useMemo(()=>scans.filter(s=>`${s.disease} ${s.classId}`.toLowerCase().includes(search.toLowerCase())),[scans,search]);
  function exportCsv(){
    const rows=[["Disease","Class ID","Confidence","Date"],...filtered.map(s=>[s.disease,s.classId,String(Math.round(s.confidence*100))+"%",new Date(s.createdAt).toISOString()])];
    const csv=rows.map(r=>r.map(v=>'"'+v.replaceAll('"','""')+'"').join(",")).join("\\n");
    const url=URL.createObjectURL(new Blob(["\\ufeff",csv],{type:"text/csv;charset=utf-8"}));
    const a=document.createElement("a");a.href=url;a.download="eggplantcare-scan-history.csv";document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
  }
  return <div className="space-y-6"><div className="flex flex-wrap justify-between items-end gap-3"><div><h1 className="text-3xl font-extrabold">Scan history</h1><p className="text-slate-500 mt-2">Search, review and export your previous leaf screenings.</p></div><button onClick={exportCsv} disabled={!filtered.length} className="btn-secondary flex items-center gap-2"><Download size={16}/> Export current page CSV</button></div>
  {!user&&<div className="panel p-6 text-center"><h2 className="font-bold">Sign in to view your scan history</h2><p className="text-sm text-slate-500 mt-2">Saved scans are private to your account.</p></div>}
  {user&&<div className="panel p-5"><div className="relative max-w-sm mb-4"><Search className="absolute left-3 top-3 text-slate-400" size={17}/><input className="field pl-10" placeholder="Search this page's disease or class…" value={search} onChange={e=>setSearch(e.target.value)}/></div>{loading?<p className="text-sm text-slate-400 py-8 text-center">Loading scan history…</p>:error?<div className="text-sm text-amber-700 bg-amber-50 p-3 rounded-xl">{error}</div>:filtered.length?<div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs text-slate-400"><tr><th className="p-3">Disease</th><th className="p-3">Class ID</th><th className="p-3">Confidence</th><th className="p-3">Date</th></tr></thead><tbody>{filtered.map(s=><tr className="border-t border-slate-100" key={s.id}><td className="p-3 font-semibold">{s.disease}</td><td className="p-3 text-slate-500">{s.classId}</td><td className="p-3">{Math.round(s.confidence*100)}%</td><td className="p-3 text-slate-500">{new Date(s.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>:<Empty icon={<Clock3/>} title={search?"No matching scans on this page":"No scan history"} text={search?"Try another disease name or class ID.":"Once you complete a scan, it will be listed here."}/>}
  {!loading&&!error&&<div className="flex justify-between items-center mt-4 text-sm"><button className="btn-secondary" disabled={!cursorHistory.length} onClick={async()=>{const next=cursorHistory.slice(0,-1);const prev=next.length?next[next.length-1]:undefined;setCursorHistory(next);await changePage(prev);}}>Previous</button><span className="text-slate-400">20 records per page · Search/export current page</span><button className="btn-secondary" disabled={!hasMore||!cursor} onClick={async()=>{if(cursor){setCursorHistory(h=>[...h,cursor]);await changePage(cursor);}}}>Next</button></div>}
  </div>}</div>;
}

const diseaseInfo=[{name:"Healthy leaf",desc:"No visible disease symptoms detected. Continue routine monitoring and good crop hygiene.",sign:"Uniform green color; no obvious lesions or unusual discoloration.",care:"Maintain balanced irrigation, nutrition and regular field monitoring."},{name:"Early blight",desc:"A fungal disease commonly associated with concentric ring-like lesions on leaves.",sign:"Brown spots that may develop concentric rings and yellowing around lesions.",care:"Remove affected plant debris, improve airflow and seek local extension guidance."},{name:"Leaf spot",desc:"A broad symptom category that can have several fungal or bacterial causes.",sign:"Small to larger dark or tan lesions, sometimes with yellow halos.",care:"Avoid overhead irrigation where possible and remove heavily affected leaves."},{name:"Leaf curl / mosaic symptoms",desc:"Leaf distortion or mosaic-like patterns can have viral, pest-related or other causes.",sign:"Curling, mottling, stunted growth or irregular light/dark patterns.",care:"Inspect for insect vectors and consult an agricultural expert for confirmation."}];
function Library(){const [q,setQ]=useState("");const items=diseaseInfo.filter(d=>(d.name+" "+d.desc+" "+d.sign).toLowerCase().includes(q.toLowerCase()));return <div className="space-y-6"><div><div className="text-xs uppercase tracking-widest text-leaf font-bold">Knowledge center</div><h1 className="text-3xl font-extrabold mt-2">Eggplant disease library</h1><p className="text-slate-500 mt-2">A starter reference for common visible leaf symptoms. Confirm diagnosis locally.</p></div><div className="relative max-w-sm"><Search className="absolute left-3 top-3 text-slate-400" size={17}/><input className="field pl-10" value={q} onChange={e=>setQ(e.target.value)} placeholder="Search diseases or symptoms…"/></div><div className="grid md:grid-cols-2 gap-4">{items.map(d=><article className="panel p-6" key={d.name}><div className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center"><Leaf/></div><h2 className="font-extrabold text-xl mt-4">{d.name}</h2><p className="text-sm text-slate-500 leading-6 mt-2">{d.desc}</p><div className="mt-4 text-sm"><strong className="text-forest">Visible signs</strong><p className="text-slate-500 mt-1">{d.sign}</p></div><div className="mt-4 text-sm"><strong className="text-forest">General care</strong><p className="text-slate-500 mt-1">{d.care}</p></div></article>)}</div>{!items.length&&<Empty icon={<Search/>} title="No results found" text="Try another symptom or disease term."/>}</div>}

function HowItWorks(){const steps=[{n:"01",icon:<Camera/>,t:"Capture a clear leaf photo",d:"Choose one eggplant leaf and photograph it in natural daylight. Keep the whole leaf in frame and avoid blur."},{n:"02",icon:<UploadCloud/>,t:"Upload your image",d:"Open Disease detection and select a JPG, PNG or WebP image under 8 MB. Sign in so the result can be saved to your account."},{n:"03",icon:<FlaskConical/>,t:"AI model screens the image",d:"The configured inference service evaluates the image and returns a predicted class with a confidence score."},{n:"04",icon:<ClipboardCheck/>,t:"Review and keep records",d:"Read the result, compare it with the disease library and revisit previous screenings in Scan history."}];return <div className="max-w-5xl mx-auto space-y-7"><div><div className="text-xs uppercase tracking-widest text-leaf font-bold">Simple workflow</div><h1 className="text-3xl font-extrabold mt-2">How EggplantCare AI works</h1><p className="text-slate-500 mt-2 max-w-2xl">A practical walkthrough from taking a photo to reviewing your crop-health screening record.</p></div><div className="grid md:grid-cols-2 gap-4">{steps.map(s=><article key={s.n} className="panel p-6"><div className="flex items-center justify-between"><span className="text-xs font-extrabold tracking-widest text-leaf">STEP {s.n}</span><span className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center">{s.icon}</span></div><h2 className="font-bold text-lg mt-5">{s.t}</h2><p className="text-sm text-slate-500 leading-6 mt-2">{s.d}</p></article>)}</div><div className="rounded-2xl bg-[#eef6ef] p-6"><h2 className="font-bold text-forest">Important limitations</h2><ul className="list-disc pl-5 text-sm text-slate-600 mt-3 space-y-2"><li>AI output is a screening estimate, not a confirmed diagnosis.</li><li>Model quality depends on its training data, supported classes and image quality.</li><li>Similar symptoms may have different causes; ask a local agricultural extension officer before treatment.</li><li>The AI inference endpoint must be configured by the project administrator for real predictions.</li></ul></div><NavLink to="/detect" className="btn-primary inline-flex items-center gap-2">Start a leaf scan <ArrowRight size={16}/></NavLink></div>}

function ProfilePage({user,onProfileUpdate}:{user:User|null;onProfileUpdate:()=>void}){
  const [profile,setProfile]=useState({...emptyProfile,profilePhotoUrl:""});
  const [loading,setLoading]=useState(false),[saving,setSaving]=useState(false),[photoBusy,setPhotoBusy]=useState(false);
  const [message,setMessage]=useState(""),[error,setError]=useState("");
  useEffect(()=>{
    let live=true;
    if(user){
      setLoading(true);setError("");
      getUserProfile(user.uid).then(p=>{
        if(live&&p)setProfile({fullName:p.fullName||user.displayName||"",phone:p.phone||"",location:p.location||"",farmSize:p.farmSize||"",cropVariety:p.cropVariety||"",bio:p.bio||"",profilePhotoUrl:p.profilePhotoUrl||user.photoURL||""});
        else if(live)setProfile(p=>({...p,fullName:user.displayName||"",profilePhotoUrl:user.photoURL||""}));
      }).catch(e=>{if(live)setError(e instanceof Error?e.message:"Could not load profile.")}).finally(()=>{if(live)setLoading(false)});
    }else{setProfile({...emptyProfile,profilePhotoUrl:""});setLoading(false)}
    return()=>{live=false};
  },[user?.uid]);
  async function save(e:FormEvent){
    e.preventDefault();setMessage("");setError("");
    if(!user){setError("Sign in to save your profile details.");return;}
    setSaving(true);
    try{
      const {profilePhotoUrl,...details}=profile;
      await updateUserProfile(user.uid,details);
      if(auth?.currentUser&&profile.fullName.trim())await updateProfile(auth.currentUser,{displayName:profile.fullName.trim()});
      setMessage("Profile updated successfully.");
    }catch(e){setError(e instanceof Error?e.message:"Could not save profile.")}
    finally{setSaving(false)}
  }
  async function changePhoto(file?:File){
    if(!file||!user)return;
    setPhotoBusy(true);setMessage("");setError("");
    try{const url=await uploadProfilePhoto(user.uid,file);setProfile(p=>({...p,profilePhotoUrl:url}));if(auth?.currentUser)await updateProfile(auth.currentUser,{photoURL:url});onProfileUpdate();setMessage("Profile photo updated.");}
    catch(e){setError(e instanceof Error?e.message:"Could not upload profile photo.")}
    finally{setPhotoBusy(false)}
  }
  return <div className="max-w-4xl mx-auto space-y-6"><div><div className="text-xs uppercase tracking-widest text-leaf font-bold">Account settings</div><h1 className="text-3xl font-extrabold mt-2">My grower profile</h1><p className="text-slate-500 mt-2">Keep your contact and farm information up to date.</p></div>
  {!user?<div className="panel p-8 text-center"><div className="w-14 h-14 rounded-2xl bg-mint text-forest grid place-items-center mx-auto"><UserRound/></div><h2 className="font-bold text-lg mt-4">Sign in to manage your profile</h2><p className="text-sm text-slate-500 mt-2">Your personal details are saved securely with your account.</p></div>:
  <form onSubmit={save} className="panel p-6 md:p-8">
    <div className="flex flex-wrap items-center gap-4 pb-6 border-b border-slate-100">
      <div className="w-20 h-20 rounded-2xl bg-mint text-forest grid place-items-center text-2xl font-extrabold overflow-hidden">{profile.profilePhotoUrl?<img src={profile.profilePhotoUrl} alt="Profile" className="w-full h-full object-cover"/>:profile.fullName?.[0]?.toUpperCase()||user.email?.[0]?.toUpperCase()||"U"}</div>
      <div className="flex-1 min-w-0"><h2 className="font-bold text-lg">{profile.fullName||"Your profile"}</h2><p className="text-sm text-slate-400 truncate">{user.email}</p><p className="text-xs text-leaf mt-1">Grower account</p></div>
      <label className="btn-secondary text-sm cursor-pointer">{photoBusy?"Uploading…":"Change photo"}<input className="hidden" type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy} onChange={e=>{void changePhoto(e.target.files?.[0]);e.currentTarget.value=""}}/></label>
    </div>
    {loading&&<p className="text-sm text-slate-400 mt-4">Loading profile…</p>}
    <div className="grid sm:grid-cols-2 gap-4 mt-6"><Field label="Full name" value={profile.fullName} onChange={v=>setProfile(p=>({...p,fullName:v}))} placeholder="Your name" required/><Field label="Phone number" value={profile.phone} onChange={v=>setProfile(p=>({...p,phone:v}))} placeholder="+880 1XXXXXXXXX"/><Field label="District / Location" value={profile.location} onChange={v=>setProfile(p=>({...p,location:v}))} placeholder="e.g. Bogura, Bangladesh"/><Field label="Farm size" value={profile.farmSize} onChange={v=>setProfile(p=>({...p,farmSize:v}))} placeholder="e.g. 30 decimals / 0.3 acre"/><Field label="Eggplant variety" value={profile.cropVariety} onChange={v=>setProfile(p=>({...p,cropVariety:v}))} placeholder="e.g. BARI Begun-8"/><div className="sm:col-span-2"><label className="block text-sm font-semibold mb-1.5">About your farm</label><textarea className="field min-h-[110px]" value={profile.bio} onChange={e=>setProfile(p=>({...p,bio:e.target.value}))} placeholder="Your growing experience, current season or goals…"/></div></div>
    {message&&<p className="text-sm text-leaf bg-mint rounded-xl p-3 mt-4">{message}</p>}{error&&<p className="text-sm text-rose-700 bg-rose-50 rounded-xl p-3 mt-4">{error}</p>}
    <div className="flex justify-end mt-5"><button disabled={saving||loading||photoBusy} className="btn-primary flex items-center gap-2"><Save size={16}/>{saving?"Saving…":"Save profile"}</button></div>
  </form>}</div>;
}

function NotFound(){return <div className="panel max-w-xl mx-auto p-10 text-center"><div className="text-5xl font-extrabold text-leaf">404</div><h1 className="text-2xl font-extrabold mt-3">Page not found</h1><p className="text-sm text-slate-500 mt-2">This page may have moved or the address is incorrect.</p><NavLink to="/" className="btn-primary inline-flex mt-6">Back to dashboard</NavLink></div>}

export default App;
