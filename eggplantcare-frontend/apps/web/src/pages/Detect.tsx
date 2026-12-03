import { useEffect, useRef, useState, type ChangeEvent, type DragEvent } from "react";
import { NavLink } from "react-router-dom";
import { ArrowRight, Camera, CheckCircle2, Cpu, FileImage, Images, LoaderCircle, ScanLine, TriangleAlert, UploadCloud } from "lucide-react";
import type { User } from "firebase/auth";
import { analyzeLeaf, IMAGE_TYPES, MAX_SCAN_BYTES, membersLabel, modelTitle, type ScanResult, type ScanStage } from "@eggplant/shared";
import { Notice, PageHeading } from "../components/ui";
import { ScanResultPanel } from "../components/ScanResultPanel";
import { useService } from "../service";
import { useI18n } from "../i18n";
import { checkPhoto, type PhotoIssue } from "../photoCheck";

export default function Detect({ user, onSignIn }: { user: User | null; onSignIn: () => void }) {
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [issues, setIssues] = useState<PhotoIssue[] | null>(null);
  const [stage, setStage] = useState<ScanStage | null>(null);
  const [error, setError] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [dragging, setDragging] = useState(false);
  const resultRef = useRef<HTMLDivElement>(null);
  const service = useService();
  const { t, tError, th, num } = useI18n();
  const modelMissing = service.health ? !service.health.aiConfigured : false;
  const active = service.model?.active;
  const activeMembers = active?.members?.length ? active.members : (service.model?.info?.members || []).map(m => m.name || "").filter(Boolean);

  useEffect(() => () => { if (preview) URL.revokeObjectURL(preview); }, [preview]);
  useEffect(() => { if (result) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }); }, [result]);

  function accept(f?: File | null) {
    if (!f) return;
    setError(""); setResult(null); setIssues(null);
    if (!IMAGE_TYPES.includes(f.type)) { setError(t("detect.badType")); return; }
    if (f.size === 0 || f.size > MAX_SCAN_BYTES) { setError(t("detect.badSize")); return; }
    setFile(f);
    setPreview(URL.createObjectURL(f));
    void checkPhoto(f).then(setIssues).catch(() => setIssues([]));
  }
  function choose(e: ChangeEvent<HTMLInputElement>) { accept(e.target.files?.[0]); e.currentTarget.value = ""; }
  function drop(e: DragEvent) { e.preventDefault(); setDragging(false); accept(e.dataTransfer.files?.[0]); }
  function reset() { setFile(null); setPreview(""); setResult(null); setError(""); setIssues(null); }

  async function submit() {
    if (!file) return;
    if (!user) { setError(t("detect.signInFirst")); return; }
    setError(""); setResult(null);
    try { setResult((await analyzeLeaf(file, setStage, service.health?.imageStorage ?? "firebase")).result); }
    catch (e) { setError(tError(e, "detect.failed")); }
    finally { setStage(null); }
  }
  const busy = stage !== null;
  const issueText = (i: PhotoIssue) => i.id === "small" ? t("check.small", { w: i.width, h: i.height }) : i.id === "dark" ? t("check.dark") : t("check.bright");

  return <div className="max-w-6xl mx-auto space-y-6">
    <div className="no-print"><PageHeading eyebrow={t("detect.eyebrow")} title={t("detect.title")} text={t("detect.lead")}/></div>
    {modelMissing && <div className="no-print"><Notice tone="warn">{t("detect.noModel")} <NavLink to="/model" className="font-bold underline">{t("detect.modelStatus")}</NavLink></Notice></div>}
    {!modelMissing && (active || activeMembers.length > 0) && <NavLink to="/model" className="no-print active-model-strip">
      <span className="w-10 h-10 rounded-xl bg-white/80 text-forest grid place-items-center shrink-0"><Cpu size={19}/></span>
      <span className="min-w-0 flex-1">
        <span className="block text-[10px] font-extrabold uppercase tracking-[.16em] text-leaf">{t("detect.activeModel")}</span>
        <span className="block font-bold text-forest truncate">{active ? modelTitle(active) : service.model?.info?.bundleId}</span>
        {activeMembers.length > 0 && <span className="block text-xs text-slate-500 truncate">{t("detect.backbones", { count: num(activeMembers.length), members: membersLabel(activeMembers) })}</span>}
      </span>
      <ArrowRight size={17} className="text-leaf shrink-0"/>
    </NavLink>}

    <div className="grid lg:grid-cols-[1.25fr_.75fr] gap-5 no-print">
      <div className="panel p-5 md:p-7">
        <label onDragOver={e => { e.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={drop}
          className={`block border-2 border-dashed rounded-2xl bg-[#f8fbf8] p-6 md:p-10 text-center cursor-pointer transition ${dragging ? "border-leaf bg-mint" : "border-[#cbdccd] hover:border-leaf"}`}>
          <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} disabled={busy}/>
          {preview ? <img src={preview} alt="" className="max-h-80 mx-auto rounded-xl object-contain"/> : <>
            <div className="w-16 h-16 rounded-2xl bg-mint text-forest grid place-items-center mx-auto"><UploadCloud size={30}/></div>
            <div className="font-bold mt-4">{t("detect.drop")}</div>
            <div className="text-sm text-slate-400 mt-2">{t("detect.dropHint")}</div>
          </>}
        </label>

        {!file && <div className="grid grid-cols-2 gap-3 mt-4">
          <label className="btn-secondary flex items-center justify-center gap-2 cursor-pointer text-sm">
            <Camera size={17}/>{t("detect.camera")}
            <input type="file" accept="image/*" capture="environment" className="sr-only" onChange={choose} disabled={busy}/>
          </label>
          <label className="btn-secondary flex items-center justify-center gap-2 cursor-pointer text-sm">
            <Images size={17}/>{t("detect.gallery")}
            <input type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" onChange={choose} disabled={busy}/>
          </label>
        </div>}

        {file && <div className="flex items-center gap-3 bg-[#f5f8f5] rounded-xl p-3 mt-4">
          <FileImage className="text-leaf shrink-0"/>
          <div className="flex-1 min-w-0"><div className="text-sm font-semibold truncate">{file.name}</div><div className="text-xs text-slate-400">{file.size >= 1024 * 1024 ? `${(file.size / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(file.size / 1024))} KB`} · {t("detect.unchanged")}</div></div>
          <button disabled={busy} onClick={reset} className="text-sm text-rose-600 font-bold disabled:opacity-40">{t("detect.remove")}</button>
        </div>}

        {file && issues && <div className={`mt-3 rounded-xl border p-3 text-sm ${issues.length ? "border-amber-200 bg-amber-50 text-amber-800" : "border-[#d5e8da] bg-[#eef6ef] text-[#2a5a3c]"}`} aria-live="polite">
          <div className="font-bold flex items-center gap-2">{issues.length ? <TriangleAlert size={15}/> : <CheckCircle2 size={15}/>}{t("check.title")}</div>
          {issues.length ? <ul className="list-disc pl-5 mt-1 space-y-0.5">{issues.map(i => <li key={i.id}>{issueText(i)}</li>)}</ul> : <p className="mt-1">{t("check.ok")}</p>}
          <p className="text-[11px] opacity-75 mt-1">{t("check.note")}</p>
        </div>}

        {error && <div role="alert" className="mt-4 p-3 rounded-xl bg-rose-50 text-rose-700 text-sm">{error}{!user && <button onClick={onSignIn} className="ml-2 underline font-bold">{t("header.signIn")}</button>}</div>}
        <button disabled={!file || busy} onClick={() => void submit()} className="btn-primary w-full mt-5 flex items-center justify-center gap-2">
          {busy ? <><LoaderCircle size={18} className="animate-spin"/>{stage === "uploading" ? t("detect.uploading") : t("detect.running")}</> : <><ScanLine size={18}/> {t("detect.analyze")}</>}
        </button>
        {stage === "analyzing" && <p className="text-xs text-slate-400 text-center mt-3">{t("detect.coldStart")}</p>}
      </div>

      <section className="panel p-6">
        <h2 className="font-bold text-lg">{t("detect.howTitle")}</h2>
        <div className="space-y-4 mt-5">{th.tips.map(tip => <div className="flex gap-3" key={tip.title}>
          <div className="w-9 h-9 rounded-xl bg-mint text-forest grid place-items-center shrink-0"><Camera size={17}/></div>
          <div><div className="text-sm font-semibold">{tip.title}</div><p className="text-xs text-slate-400 mt-1 leading-5">{tip.text}</p></div>
        </div>)}</div>
        <p className="text-[11px] text-slate-400 mt-5 leading-5">{t("detect.howNote")}</p>
      </section>
    </div>

    <div ref={resultRef}>{result && <ScanResultPanel scan={result} imageUrl={preview} sourceFile={file}/>}</div>
  </div>;
}
