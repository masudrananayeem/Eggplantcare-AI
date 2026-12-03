import { useState } from "react";
import { Eye, EyeOff, LoaderCircle, ScanSearch } from "lucide-react";
import { explainScan, type Explanation } from "@eggplant/shared";
import { useI18n } from "../i18n";

/** Probability drops below this are treated as "no visible effect" (display rule only). */
const MIN_VISIBLE_DROP = 0.005;

/**
 * Leaf image with an optional occlusion-map overlay. The overlay uses the
 * original image's fractional coordinates, so the SVG is stretched exactly over
 * the rendered image box (the wrapper shrink-wraps the <img>).
 */
export function LeafImage({ src, alt, explanation, showMap }: { src: string; alt: string; explanation?: Explanation | null; showMap?: boolean }) {
  const max = explanation ? Math.max(0, ...explanation.cells.map(c => c.drop)) : 0;
  // Absolute floor: tiny drops stay faint instead of being stretched to full colour.
  const scale = Math.max(max, MIN_VISIBLE_DROP * 5);
  return <div className="relative inline-block max-w-full align-top">
    <img src={src} alt={alt} className="block max-h-64 w-auto max-w-full rounded-2xl bg-[#f3f6f3] border border-slate-100"/>
    {explanation && showMap && max >= MIN_VISIBLE_DROP && <svg className="absolute inset-0 w-full h-full rounded-2xl pointer-events-none" viewBox="0 0 1 1" preserveAspectRatio="none" aria-hidden="true">
      {explanation.cells.filter(c => c.drop > 0).map((c, i) => <rect key={i} x={c.x} y={c.y} width={c.w} height={c.h} fill="#e4572e" fillOpacity={0.6 * Math.min(1, c.drop / scale)}/>)}
    </svg>}
  </div>;
}

/** Button + legend for requesting and toggling the map. Returns the explanation via onChange. */
export function ExplanationControls({ scanId, sourceFile, canExplain = true, targetLabel, explanation, showMap, onExplanation, onToggle }: {
  scanId: string; sourceFile?: File | null; canExplain?: boolean; targetLabel: string; explanation: Explanation | null; showMap: boolean;
  onExplanation: (e: Explanation) => void; onToggle: () => void;
}) {
  const { t, tError } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function load() {
    setBusy(true); setError("");
    try { onExplanation(await explainScan(scanId, sourceFile)); }
    catch (e) { setError(tError(e, "err.EXPLAIN_FAILED")); }
    finally { setBusy(false); }
  }
  const hasSignal = explanation?.cells.some(c => c.drop >= MIN_VISIBLE_DROP);
  return <div className="no-print rounded-2xl border border-slate-100 bg-[#fafcfa] p-3 text-xs space-y-2">
    <div className="flex flex-wrap items-center gap-2 justify-between">
      <span className="font-bold text-slate-600 flex items-center gap-1.5"><ScanSearch size={15}/>{t("explain.title")}</span>
      {!canExplain ? null : !explanation ? <button type="button" className="btn-secondary !py-1.5 !px-3 text-xs inline-flex items-center gap-1.5" disabled={busy} onClick={() => void load()}>
        {busy ? <><LoaderCircle size={14} className="animate-spin"/>{t("explain.loading")}</> : t("explain.show")}
      </button> : <button type="button" className="btn-secondary !py-1.5 !px-3 text-xs inline-flex items-center gap-1.5" onClick={onToggle}>
        {showMap ? <><EyeOff size={14}/>{t("explain.hide")}</> : <><Eye size={14}/>{t("explain.showAgain")}</>}
      </button>}
    </div>
    {!canExplain && <p className="text-slate-400 leading-5">{t("explain.notStored")}</p>}
    {error && <p role="alert" className="text-rose-700">{error}</p>}
    {explanation && <>
      <p className="text-slate-600">{hasSignal ? t("explain.legend", { cls: targetLabel }) : t("explain.none")}</p>
      <p className="text-slate-400 leading-5">{t("explain.caveat", { grid: explanation.grid })}</p>
    </>}
  </div>;
}
