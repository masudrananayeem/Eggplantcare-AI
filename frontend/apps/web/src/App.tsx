import { useEffect, useState, type ChangeEvent, type ReactNode } from "react";
import { NavLink, Route, Routes, useLocation, useNavigate } from "react-router-dom";
import { Activity, BarChart3, Bell, BookOpen, CheckCircle2, ChevronRight, CircleHelp, Clock3, FileImage, FlaskConical, History, Home, Leaf, LogOut, Menu, ScanLine, ShieldCheck, Sprout, UploadCloud, UserRound, X } from "lucide-react";
import { onAuthStateChanged, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { auth, firebaseConfigured } from "@eggplant/shared";
import { analyzeLeaf, checkHealth, createUserProfile, getMyScans } from "@eggplant/shared";
import type { ScanResult } from "@eggplant/shared";

const nav = [
  { to: "/", label: "Overview", icon: Home },
  { to: "/detect", label: "Disease detection", icon: ScanLine },
  { to: "/history", label: "Scan history", icon: History },
  { to: "/library", label: "Disease library", icon: BookOpen }
];

function App() {
  const [user,setUser] = useState<User|null>(null);
  const [authReady,setAuthReady] = useState(!firebaseConfigured);
  const [mobileOpen,setMobileOpen] = useState(false);
  const [apiReady,setApiReady] = useState(false);
  const [authOpen,setAuthOpen] = useState(false);
  const [authMode,setAuthMode] = useState<"signin"|"signup">("signin");
  const [authEmail,setAuthEmail] = useState("");
  const [authPassword,setAuthPassword] = useState("");
  const [authBusy,setAuthBusy] = useState(false);
  const [authError,setAuthError] = useState("");
  const location = useLocation();
  useEffect(() => {
    checkHealth().then(r=>setApiReady(r.ok)).catch(()=>setApiReady(false));
    if (auth) return onAuthStateChanged(auth,u=>{setUser(u);setAuthReady(true)});
  },[]);
  const pageTitle = nav.find(n=>n.to===location.pathname)?.label || "Your plant health workspace";
  if (!authReady) return <div className="min-h-screen grid place-items-center text-forest">Loading EggplantCare AI…</div>;
  return <div className="min-h-screen bg-[#f5f8f5]">
    <aside className={`fixed z-40 inset-y-0 left-0 w-[260px] bg-white border-r border-[#e8eee9] px-5 py-6 flex flex-col transition-transform lg:translate-x-0 ${mobileOpen?"translate-x-0":"-translate-x-full"}`}>
      <div className="flex items-center gap-3 px-2 mb-10"><div className="w-11 h-11 rounded-2xl bg-forest text-white grid place-items-center"><Sprout size={24}/></div><div><div className="font-display font-extrabold text-[17px] text-forest">EggplantCare</div><div className="text-[10px] tracking-[.18em] text-leaf font-bold">AI DIAGNOSIS</div></div><button className="ml-auto lg:hidden" onClick={()=>setMobileOpen(false)}><X/></button></div>
      <div className="text-[10px] uppercase tracking-[.18em] text-slate-400 font-bold px-3 mb-3">Workspace</div>
      <nav className="space-y-1">{nav.map(n=><NavLink key={n.to} to={n.to} end className={({isActive})=>`sidebar-link ${isActive?"active":""}`} onClick={()=>setMobileOpen(false)}><n.icon size={18}/>{n.label}</NavLink>)}</nav>
      <div className="mt-8 text-[10px] uppercase tracking-[.18em] text-slate-400 font-bold px-3 mb-3">Information</div>
      <a href="#how" className="sidebar-link"><CircleHelp size={18}/>How it works</a>
      <div className="mt-auto rounded-2xl bg-[#f0f7f1] p-4"><div className="flex items-center gap-2 text-forest font-bold text-sm"><ShieldCheck size={17}/> AI screening tool</div><p className="text-xs text-slate-500 leading-5 mt-2">For preliminary screening only. Confirm uncertain symptoms with an agricultural expert.</p></div>
    </aside>
    {mobileOpen&&<div className="fixed inset-0 bg-black/30 z-30 lg:hidden" onClick={()=>setMobileOpen(false)}/>}
    <main className="lg:ml-[260px] min-h-screen">
      <header className="h-[76px] bg-white/90 backdrop-blur border-b border-[#e8eee9] sticky top-0 z-20 flex items-center justify-between px-5 md:px-9">
        <div className="flex items-center gap-3"><button className="lg:hidden text-forest" onClick={()=>setMobileOpen(true)}><Menu/></button><div><div className="text-xs text-slate-400">EggplantCare AI / Workspace</div><div className="font-display font-bold text-lg">{pageTitle}</div></div></div>
        <div className="flex items-center gap-3"><span className={`hidden sm:flex items-center gap-2 text-xs font-semibold ${apiReady?"text-leaf":"text-amber-600"}`}><span className={`w-2 h-2 rounded-full ${apiReady?"bg-leaf":"bg-amber-400"}`}/>{apiReady?"API connected":"API not connected"}</span><button className="block text-xs sm:text-sm font-bold text-forest border border-[#dce9df] rounded-xl px-3 py-2" onClick={async()=>{if(user&&auth)await signOut(auth);else{setAuthError("");setAuthOpen(true)}}}>{user?"Sign out":"Sign in"}</button><div className="w-10 h-10 rounded-full bg-mint text-forest grid place-items-center font-bold">{user?.email?.[0]?.toUpperCase()||"G"}</div></div>
      </header>
      <div className="max-w-[1440px] mx-auto p-5 md:p-9"><Routes>
        <Route path="/" element={<Dashboard user={user}/>}/>
        <Route path="/detect" element={<Detect/>}/>
        <Route path="/history" element={<HistoryPage/>}/>
        <Route path="/library" element={<Library/>}/>
      </Routes>
      <footer className="text-xs text-slate-400 border-t border-slate-200 mt-12 pt-5 flex flex-wrap justify-between gap-2"><span>© 2025 EggplantCare AI · Final Year Design Project</span><span>AI-assisted screening · Not a substitute for expert diagnosis</span></footer>
      </div>
      {authOpen&&<div className="fixed inset-0 z-50 bg-[#102319]/55 backdrop-blur-sm grid place-items-center p-4" onClick={()=>setAuthOpen(false)}><div className="bg-white rounded-3xl shadow-2xl w-full max-w-md p-7" onClick={e=>e.stopPropagation()}><div className="flex items-center justify-between"><div className="w-12 h-12 rounded-2xl bg-mint text-forest grid place-items-center"><Sprout/></div><button onClick={()=>setAuthOpen(false)} className="text-slate-400"><X/></button></div><h2 className="font-extrabold text-2xl mt-5">{authMode==="signin"?"Welcome back":"Create your account"}</h2><p className="text-sm text-slate-500 mt-2">Sign in to save scans and access your personal screening history.</p><form className="mt-6 space-y-3" onSubmit={async e=>{e.preventDefault();setAuthError("");if(!auth){setAuthError("Firebase is not configured yet. You can preview the interface, but sign-in requires Firebase settings in frontend/.env.");return;}setAuthBusy(true);try{if(authMode==="signin")await signInWithEmailAndPassword(auth,authEmail,authPassword);else {const credential=await createUserWithEmailAndPassword(auth,authEmail,authPassword);await createUserProfile(credential.user);}setAuthOpen(false);setAuthEmail("");setAuthPassword("");}catch(err){setAuthError(err instanceof Error?err.message:"Authentication failed.");}finally{setAuthBusy(false);}}}><label className="block text-sm font-semibold">Email address</label><input className="field" type="email" required value={authEmail} onChange={e=>setAuthEmail(e.target.value)} placeholder="you@example.com"/><label className="block text-sm font-semibold">Password</label><input className="field" type="password" minLength={6} required value={authPassword} onChange={e=>setAuthPassword(e.target.value)} placeholder="At least 6 characters"/>{authError&&<p className="text-sm text-rose-600 bg-rose-50 rounded-xl p-3">{authError}</p>}<button disabled={authBusy} className="btn-primary w-full mt-2">{authBusy?"Please wait…":authMode==="signin"?"Sign in":"Create account"}</button></form><p className="text-sm text-slate-500 text-center mt-5">{authMode==="signin"?"New to EggplantCare?":"Already have an account?"} <button className="text-leaf font-bold" onClick={()=>{setAuthMode(authMode==="signin"?"signup":"signin");setAuthError("")}}>{authMode==="signin"?"Create account":"Sign in"}</button></p><p className="text-xs text-slate-400 mt-4 text-center">Your account is protected by Firebase Authentication.</p></div></div>}
    </main>
  </div>;
}

function Dashboard({user}:{user:User|null}) {
  const [scans,setScans]=useState<ScanResult[]>([]);
  useEffect(()=>{getMyScans().then(r=>setScans(r.scans)).catch(()=>{});},[user?.uid]);
  const healthy=scans.filter(s=>s.classId==="healthy").length;
  return <div className="space-y-7">
    <section className="relative overflow-hidden rounded-[26px] bg-forest text-white p-7 md:p-10">
      <div className="absolute -right-10 -top-24 w-80 h-80 rounded-full border-[42px] border-white/5"/><div className="absolute right-20 -bottom-36 w-72 h-72 rounded-full border-[34px] border-white/5"/>
      <div className="relative max-w-2xl"><div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1.5 text-xs text-green-100 mb-5"><Sparkle/> SMART CROP HEALTH ASSISTANT</div><h1 className="text-3xl md:text-[42px] leading-tight font-extrabold">Healthier eggplants<br/><span className="text-[#9be0ae]">start with one scan.</span></h1><p className="text-green-100/80 mt-4 max-w-lg leading-7">Upload a clear photo of an eggplant leaf to screen for visible disease symptoms and explore next-step guidance.</p><a href="/detect" className="inline-flex items-center gap-2 bg-white text-forest rounded-xl px-5 py-3 font-bold text-sm mt-7 hover:bg-green-50">Analyze a leaf <ChevronRight size={17}/></a></div>
      <div className="absolute right-10 bottom-0 hidden xl:block opacity-90"><Leaf size={170} strokeWidth={.7}/></div>
    </section>
    <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
      <Stat icon={<ScanLine/>} label="Total scans" value={scans.length.toString()} note="Your scan records"/>
      <Stat icon={<CheckCircle2/>} label="Healthy results" value={healthy.toString()} note="Based on completed scans"/>
      <Stat icon={<Activity/>} label="Disease results" value={(scans.length-healthy).toString()} note="Based on completed scans"/>
      <Stat icon={<FlaskConical/>} label="AI model status" value="Pending" note="Connect your trained model"/>
    </div>
    <div className="grid xl:grid-cols-[1.4fr_1fr] gap-5">
      <section className="panel p-6"><div className="flex justify-between items-center mb-5"><div><h2 className="font-bold text-lg">Recent activity</h2><p className="text-sm text-slate-400 mt-1">Your latest leaf screening records</p></div><a href="/history" className="text-sm text-leaf font-bold">View all</a></div>
        {scans.length? <div className="space-y-3">{scans.slice(0,4).map(s=><div key={s.id} className="flex items-center gap-3 border-b last:border-0 border-slate-100 pb-3"><div className="w-10 h-10 rounded-xl bg-mint text-forest grid place-items-center"><Leaf size={19}/></div><div className="flex-1"><div className="font-semibold text-sm">{s.disease}</div><div className="text-xs text-slate-400">{new Date(s.createdAt).toLocaleString()}</div></div><div className="text-sm font-bold text-forest">{Math.round(s.confidence*100)}%</div></div>)}</div>:<Empty icon={<History/>} title="No scans yet" text="Your completed leaf analyses will appear here."/>}
      </section>
      <section className="panel p-6"><div className="flex items-center gap-2"><div className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center"><BookOpen size={18}/></div><h2 className="font-bold">Quick guidance</h2></div><div className="space-y-4 mt-5">{["Photograph one leaf at a time in natural light.","Keep the full leaf visible and focus on affected areas.","Avoid blurry images, shadows and busy backgrounds.","Use the result as screening guidance, not a final diagnosis."].map((x,i)=><div className="flex gap-3 text-sm text-slate-600" key={i}><span className="w-6 h-6 shrink-0 rounded-full bg-[#edf6ef] text-leaf grid place-items-center text-xs font-bold">{i+1}</span>{x}</div>)}</div></section>
    </div>
    <div id="how" className="grid md:grid-cols-3 gap-4">{[{n:"01",t:"Capture",d:"Take a clear close-up photo of an eggplant leaf."},{n:"02",t:"Analyze",d:"Submit the image to the configured AI inference service."},{n:"03",t:"Review",d:"Read the predicted class, confidence and guidance."}].map(x=><div className="panel p-5" key={x.n}><div className="text-xs text-leaf font-extrabold tracking-widest">{x.n}</div><h3 className="font-bold text-lg mt-2">{x.t}</h3><p className="text-sm text-slate-500 mt-2 leading-6">{x.d}</p></div>)}</div>
  </div>;
}
function Sparkle(){return <span>✦</span>}
function Stat({icon,label,value,note}:{icon:ReactNode;label:string;value:string;note:string}){return <div className="panel p-5"><div className="flex justify-between"><span className="text-sm text-slate-500">{label}</span><span className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center">{icon}</span></div><div className="text-3xl font-extrabold font-display mt-3">{value}</div><div className="text-xs text-slate-400 mt-1">{note}</div></div>}
function Empty({icon,title,text}:{icon:ReactNode;title:string;text:string}){return <div className="py-10 text-center"><div className="w-12 h-12 rounded-2xl bg-mint text-forest grid place-items-center mx-auto">{icon}</div><div className="font-bold mt-3">{title}</div><p className="text-sm text-slate-400 mt-1">{text}</p></div>}

function Detect(){
  const [file,setFile]=useState<File|null>(null),[preview,setPreview]=useState(""),[busy,setBusy]=useState(false),[error,setError]=useState(""),[result,setResult]=useState<ScanResult|null>(null);
  function choose(e:ChangeEvent<HTMLInputElement>){const f=e.target.files?.[0];if(!f)return;setError("");setResult(null);if(!["image/jpeg","image/png","image/webp"].includes(f.type)){setError("Please choose a JPG, PNG or WebP image.");return;}if(f.size>8*1024*1024){setError("Image must be smaller than 8 MB.");return;}setFile(f);setPreview(URL.createObjectURL(f));}
  async function submit(){if(!file)return;setBusy(true);setError("");setResult(null);try{const r=await analyzeLeaf(file);setResult(r.result);}catch(e){setError(e instanceof Error?e.message:"Analysis failed. Please try again.");}finally{setBusy(false);}}
  return <div className="max-w-4xl mx-auto space-y-6"><div><div className="text-xs uppercase tracking-widest text-leaf font-bold">AI-powered screening</div><h1 className="text-3xl font-extrabold mt-2">Eggplant leaf detection</h1><p className="text-slate-500 mt-2">Upload a clear image of a single eggplant leaf to begin screening.</p></div>
    <div className="panel p-5 md:p-8"><label className="block border-2 border-dashed border-[#cbdccd] hover:border-leaf rounded-2xl bg-[#f8fbf8] p-6 md:p-10 text-center cursor-pointer transition"><input type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={choose}/>{preview?<img src={preview} className="max-h-72 mx-auto rounded-xl object-contain"/>:<><div className="w-16 h-16 rounded-2xl bg-mint text-forest grid place-items-center mx-auto"><UploadCloud size={30}/></div><div className="font-bold mt-4">Drop your leaf image here</div><div className="text-sm text-slate-400 mt-2">or browse files · JPG, PNG, WebP · Max 8 MB</div></>}</label>
      {file&&<div className="flex items-center gap-3 bg-[#f5f8f5] rounded-xl p-3 mt-4"><FileImage className="text-leaf"/><div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{file.name}</div><div className="text-xs text-slate-400">{(file.size/1024/1024).toFixed(2)} MB</div></div><button onClick={()=>{setFile(null);setPreview("");setResult(null)}} className="text-sm text-rose-600 font-bold">Remove</button></div>}
      {error&&<div className="mt-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}</div>}
      <button disabled={!file||busy} onClick={submit} className="btn-primary w-full mt-5 flex items-center justify-center gap-2">{busy?<><span className="animate-spin">◌</span> Analyzing image…</>:<><ScanLine size={18}/> Analyze leaf image</>}</button>
      <p className="text-xs text-slate-400 text-center mt-3">Your image is sent to the configured inference API. It is not analyzed locally.</p>
    </div>
    {result&&<div className="panel p-6"><div className="flex items-center gap-2 text-leaf font-bold"><CheckCircle2/> Analysis complete</div><div className="grid md:grid-cols-[1fr_auto] gap-4 items-center mt-4"><div><div className="text-xs text-slate-400 uppercase tracking-wider">Predicted class</div><h2 className="text-2xl font-extrabold mt-1">{result.disease}</h2><p className="text-sm text-slate-500 mt-2">Review this screening result with visible symptoms and local agricultural guidance.</p></div><div className="rounded-2xl bg-mint p-5 text-center"><div className="text-3xl font-extrabold text-forest">{Math.round(result.confidence*100)}%</div><div className="text-xs text-leaf font-bold">Confidence</div></div></div></div>}
    <div className="rounded-2xl bg-amber-50 border border-amber-100 p-4 text-sm text-amber-800"><strong>Important:</strong> This tool provides preliminary AI screening only. Model predictions may be incorrect. Do not apply pesticides or make crop-management decisions based solely on this result.</div>
  </div>;
}

function HistoryPage(){const [scans,setScans]=useState<ScanResult[]>([]),[error,setError]=useState("");useEffect(()=>{getMyScans().then(r=>setScans(r.scans)).catch(e=>setError(e.message))},[]);return <div className="space-y-6"><div><h1 className="text-3xl font-extrabold">Scan history</h1><p className="text-slate-500 mt-2">A record of your previous leaf screenings.</p></div><div className="panel p-5">{error?<p className="text-sm text-amber-700">{error}</p>:scans.length?<div className="overflow-x-auto"><table className="w-full text-sm"><thead className="text-left text-xs text-slate-400"><tr><th className="p-3">Disease</th><th className="p-3">Class ID</th><th className="p-3">Confidence</th><th className="p-3">Date</th></tr></thead><tbody>{scans.map(s=><tr className="border-t border-slate-100" key={s.id}><td className="p-3 font-semibold">{s.disease}</td><td className="p-3 text-slate-500">{s.classId}</td><td className="p-3">{Math.round(s.confidence*100)}%</td><td className="p-3 text-slate-500">{new Date(s.createdAt).toLocaleString()}</td></tr>)}</tbody></table></div>:<Empty icon={<Clock3/>} title="No scan history" text="Once you complete a scan, it will be listed here."/>}</div></div>}
const diseaseInfo=[{name:"Healthy leaf",desc:"No visible disease symptoms detected. Continue routine monitoring and good crop hygiene.",sign:"Uniform green color; no obvious lesions or unusual discoloration.",care:"Maintain balanced irrigation, nutrition and regular field monitoring."},{name:"Early blight",desc:"A fungal disease commonly associated with concentric ring-like lesions on leaves.",sign:"Brown spots that may develop concentric rings and yellowing around lesions.",care:"Remove affected plant debris, improve airflow and seek local extension guidance."},{name:"Leaf spot",desc:"A broad symptom category that can have several fungal or bacterial causes.",sign:"Small to larger dark or tan lesions, sometimes with yellow halos.",care:"Avoid overhead irrigation where possible and remove heavily affected leaves."},{name:"Leaf curl / mosaic symptoms",desc:"Leaf distortion or mosaic-like patterns can have viral, pest-related or other causes.",sign:"Curling, mottling, stunted growth or irregular light/dark patterns.",care:"Inspect for insect vectors and consult an agricultural expert for confirmation."}];
function Library(){return <div className="space-y-6"><div><div className="text-xs uppercase tracking-widest text-leaf font-bold">Knowledge center</div><h1 className="text-3xl font-extrabold mt-2">Eggplant disease library</h1><p className="text-slate-500 mt-2">A starter reference for common visible leaf symptoms. Confirm diagnosis locally.</p></div><div className="grid md:grid-cols-2 gap-4">{diseaseInfo.map((d,i)=><article className="panel p-6" key={d.name}><div className="w-11 h-11 rounded-xl bg-mint text-forest grid place-items-center"><Leaf/></div><h2 className="font-extrabold text-xl mt-4">{d.name}</h2><p className="text-sm text-slate-500 leading-6 mt-2">{d.desc}</p><div className="mt-4 text-sm"><strong className="text-forest">Visible signs</strong><p className="text-slate-500 mt-1">{d.sign}</p></div><div className="mt-4 text-sm"><strong className="text-forest">General care</strong><p className="text-slate-500 mt-1">{d.care}</p></div></article>)}</div></div>}
export default App;
