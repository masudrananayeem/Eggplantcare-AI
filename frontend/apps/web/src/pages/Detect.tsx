import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { NavLink } from "react-router-dom";
import { Camera, FileImage, LoaderCircle, ScanLine, UploadCloud } from "lucide-react";
import type { User } from "firebase/auth";
import { analyzeLeaf, DEPLOYMENT_INPUT_SPEC, validateLeafImage, type ScanResult, type ScanStage } from "@eggplant/shared";
import { Notice, PageHeading } from "../components/ui";
import { ScanResultPanel } from "../components/ScanResultPanel";
import { useService } from "../service";

export default function Detect({ user, onSignIn }: { user: User | null; onSignIn: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [stage, setStage] = useState<ScanStage | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const service = useService();
  const modelMissing = service.health ? !service.health.aiConfigured : false;

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => { if (result) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [result]);

  function accept(f?: File | null) {
    if (!f) return;
    setError(""); setResult(null);
    const problem = validateLeafImage(f);
    if (problem) { setError(problem); return; }
    setFile(f);
    setPreview(URL.createObjectURL(f));
  }
  function choose(e: ChangeEvent<HTMLInputElement>) { accept(e.target.files?.[0]); e.currentTarget.value = ""; }
  function drop(e: DragEvent) { e.preventDefault(); setDragging(false); accept(e.dataTransfer.files?.[0]); }

  async function submit() {
    if (!file) return;
    if (!user) { setError("Please sign in before analyzing. Your scan is saved to your private account."); return; }
    setError(""); setResult(null);
    try { setResult((await analyzeLeaf(file, setStage)).result); }
    catch (e) { setError(e instanceof Error ? e.message : "Analysis failed. Please try again."); }
    finally { setStage(null); }
  }
  const busy = stage !== null;

  return <div className="max-w-6xl mx-auto space-y-6">
    <PageHeading eyebrow="Ensemble screening" title="Analyze an eggplant leaf" text="Upload one leaf photo. Three models (MobileNetV3-Small, EfficientNet-B0, ConvNeXt-Tiny) each score it, and their probabilities are averaged."/>
    {modelMissing && <Notice tone="warn">The trained model is not connected yet, so analysis will return “not configured”. No result is ever simulated. <NavLink to="/model" className="font-bold underline">Model status</NavLink></Notice>}

    <div className="grid lg:grid-cols-[1.25fr_.75fr] gap-5">
      <div className="panel p-5 md:p-7">
        <label onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}
          className={`block border-2 border-dashed rounded-2xl bg-[#f8fbf8] p-6 md:p-10 text-center cursor-pointer transition ${dragging ? "border-leaf bg-mint" : "border-[#cbdccd] hover:border-leaf"}`}>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} disabled={busy}/>
          {preview ? <img src={preview} alt="Selected eggplant leaf" className="max-h-80 mx-auto rounded-xl object-contain"/> : <>
            <div className="w-16 h-16 rounded-2xl bg-mint text-forest grid place-items-center mx-auto"><UploadCloud size={30}/></div>
            <div className="font-bold mt-4">Choose or drop a leaf photo</div>
            <div className="text-sm text-slate-400 mt-2">JPG, PNG or WebP · up to 8 MB · on a phone you can take a photo directly</div>
          </>}
        </label>
        {file && <div className="flex items-center gap-3 bg-[#f5f8f5] rounded-xl p-3 mt-4">
          <FileImage className="text-leaf"/>
          <div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{file.name}</div><div className="text-xs text-slate-400">{(file.size / 1024 / 1024).toFixed(2)} MB · uploaded unchanged (no resizing in the browser)</div></div>
          <button disabled={busy} onClick={() => { setFile(null); setPreview(""); setResult(null); setError(""); }} className="text-sm text-rose-600 font-bold disabled:opacity-40">Remove</button>
        </div>}
        {error && <div role="alert" className="mt-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}{!user && <button onClick={onSignIn} className="ml-2 underline font-bold">Sign in</button>}</div>}
        <button disabled={!file || busy} onClick={() => void submit()} className="btn-primary w-full mt-5 flex items-center justify-center gap-2">
          {busy ? <><LoaderCircle size={18} className="animate-spin"/>{stage === "uploading" ? "Uploading photo…" : "Running the three models…"}</> : <><ScanLine size={18}/> Analyze leaf</>}
        </button>
        {stage === "analyzing" && <p className="text-xs text-slate-400 text-center mt-3">The first scan after a quiet period can take up to a minute while the free model server wakes up.</p>}
      </div>

      <section className="panel p-6">
        <div className="flex items-center justify-between"><h2 className="font-bold text-lg">How to take the photo</h2>{DEPLOYMENT_INPUT_SPEC.status === "draft" && <span className="text-[10px] font-bold uppercase tracking-wider text-amber-600 bg-amber-50 rounded-full px-2 py-1">Draft spec</span>}</div>
        <div className="space-y-4 mt-5">{DEPLOYMENT_INPUT_SPEC.tips.map(t => <div className="flex gap-3" key={t.title}>
          <div className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center shrink-0"><Camera size={17}/></div>
          <div><div className="text-sm font-semibold">{t.title}</div><p className="text-xs text-slate-400 mt-1 leading-5">{t.text}</p></div>
        </div>)}</div>
        <p className="text-[11px] text-slate-400 mt-5 leading-5">These instructions follow the study's field image collection protocol so that app photos resemble the images the model is evaluated on.</p>
      </section>
    </div>

    <div ref={resultRef}>{result && <ScanResultPanel scan={result} imageUrl={preview}/>}</div>
  </div>;
}
