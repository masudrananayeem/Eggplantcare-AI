import { useEffect, useState } from "react";
import { Clock3, Download, Eye, X } from "lucide-react";
import type { User } from "firebase/auth";
import {
  auth, CLASSES, CLASS_ORDER, downloadCsv, getMyScansPage, getScanImageUrl, PAGE_SIZE, percent, probabilityRows, reviewFlags,
  type ScanCursor, type ScanRecord
} from "@eggplant/shared";
import { ClassBadge, Empty, PageHeading } from "../components/ui";
import { ScanResultPanel } from "../components/ScanResultPanel";

export default function HistoryPage({ user }: { user: User | null }) {
  const [scans, setScans] = useState<ScanRecord[]>([]);
  const [error, setError] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [loading, setLoading] = useState(Boolean(user));
  const [cursor, setCursor] = useState<ScanCursor | null>(null);
  const [cursorHistory, setCursorHistory] = useState<ScanCursor[]>([]);
  const [selected, setSelected] = useState<ScanRecord | null>(null);

  async function load(pageCursor: ScanCursor | undefined, uid: string, isActive: () => boolean = () => true) {
    setLoading(true); setError("");
    try {
      const page = await getMyScansPage(pageCursor, classFilter || undefined);
      if (!isActive() || auth?.currentUser?.uid !== uid) return;
      setScans(page.scans); setCursor(page.nextCursor);
    } catch (e) {
      if (isActive()) setError(e instanceof Error ? e.message : "Could not load scans.");
    } finally { if (isActive()) setLoading(false); }
  }

  useEffect(() => {
    let active = true;
    setScans([]); setCursor(null); setCursorHistory([]);
    if (!user) { setLoading(false); setError(""); return; }
    void load(undefined, user.uid, () => active);
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid, classFilter]);

  function exportCsv() {
    downloadCsv("eggplantcare-scan-history.csv", [
      ["scan_id", "created_at", "predicted_class", "fused_probability", ...CLASS_ORDER.map(id => `p_${id}`), "flags", "model_bundle", "fusion", "image_sha256"],
      ...scans.map(s => [
        s.id, s.createdAt, s.classId, s.confidence.toFixed(4),
        ...probabilityRows(s).map(r => r.probability === null ? "" : r.probability.toFixed(4)),
        reviewFlags(s).map(f => f.id).join(";"), s.model?.bundleId || "", s.fusionMethod || "", s.imageSha256 || ""
      ])
    ]);
  }

  return <div className="space-y-6">
    <PageHeading title="Scan history" text="Your saved screenings, newest first. Open a scan to see every model's output.">
      <button onClick={exportCsv} disabled={!scans.length} className="btn-secondary flex items-center gap-2"><Download size={16}/> Export this page (CSV)</button>
    </PageHeading>
    {!user && <div className="panel p-6 text-center"><h2 className="font-bold">Sign in to view your scan history</h2><p className="text-sm text-slate-500 mt-2">Saved scans are private to your account.</p></div>}
    {user && <div className="panel p-5">
      <div className="flex flex-wrap items-center gap-3 mb-4">
        <label className="text-sm font-semibold" htmlFor="class-filter">Predicted class</label>
        <select id="class-filter" className="field max-w-[240px]" value={classFilter} onChange={e => setClassFilter(e.target.value)} disabled={loading}>
          <option value="">All classes</option>
          {CLASS_ORDER.map(id => <option key={id} value={id}>{CLASSES[id].label}</option>)}
        </select>
      </div>
      {loading ? <p className="text-sm text-slate-400 py-8 text-center">Loading scan history…</p>
        : error ? <div className="text-sm text-amber-700 bg-amber-50 p-3 rounded-xl">{error}</div>
        : scans.length ? <div className="overflow-x-auto"><table className="w-full text-sm">
          <thead className="text-left text-xs text-slate-400"><tr><th className="p-3">Prediction</th><th className="p-3">Probability</th><th className="p-3">Notes</th><th className="p-3">Date</th><th className="p-3"><span className="sr-only">Open</span></th></tr></thead>
          <tbody>{scans.map(s => <tr className="border-t border-slate-100" key={s.id}>
            <td className="p-3"><ClassBadge classId={s.classId}/></td>
            <td className="p-3 font-semibold">{percent(s.confidence)}</td>
            <td className="p-3 text-xs text-slate-500">{reviewFlags(s).map(f => f.label).join(", ") || "—"}</td>
            <td className="p-3 text-slate-500 whitespace-nowrap">{new Date(s.createdAt).toLocaleString()}</td>
            <td className="p-3 text-right"><button className="btn-secondary !py-1.5 !px-3 text-xs inline-flex items-center gap-1" onClick={() => setSelected(s)}><Eye size={14}/> Details</button></td>
          </tr>)}</tbody>
        </table></div>
        : <Empty icon={<Clock3/>} title={classFilter ? "No scans with this prediction" : "No scan history"} text={classFilter ? "Choose another class or All classes." : "Once you complete a scan, it will be listed here."}/>}
      {!error && (cursorHistory.length > 0 || cursor) && <div className="flex justify-between items-center mt-4 text-sm">
        <button className="btn-secondary" disabled={loading || !cursorHistory.length} onClick={() => {
          const next = cursorHistory.slice(0, -1); setCursorHistory(next); void load(next[next.length - 1], user.uid);
        }}>Previous</button>
        <span className="text-slate-400">Page {cursorHistory.length + 1} · {PAGE_SIZE} per page</span>
        <button className="btn-secondary" disabled={loading || !cursor} onClick={() => {
          if (cursor) { setCursorHistory(h => [...h, cursor]); void load(cursor, user.uid); }
        }}>Next</button>
      </div>}
    </div>}
    {selected && <ScanDetail scan={selected} onClose={() => setSelected(null)}/>}
  </div>;
}

function ScanDetail({ scan, onClose }: { scan: ScanRecord; onClose: () => void }) {
  const [imageUrl, setImageUrl] = useState<string>();
  const [imageError, setImageError] = useState(false);
  useEffect(() => {
    let active = true;
    if (scan.imagePath) getScanImageUrl(scan.imagePath).then(u => { if (active) setImageUrl(u); }).catch(() => { if (active) setImageError(true); });
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => { active = false; window.removeEventListener("keydown", onKey); };
  }, [scan, onClose]);
  return <div className="fixed inset-0 z-50 bg-[#102319]/60 backdrop-blur-sm grid place-items-center p-3 overflow-y-auto" onClick={onClose}>
    <div role="dialog" aria-modal="true" aria-label="Scan details" className="bg-white rounded-3xl shadow-2xl w-full max-w-4xl p-6 md:p-8 my-auto" onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between mb-5">
        <div><div className="font-extrabold text-lg">Scan details</div><div className="text-xs text-slate-400">{new Date(scan.createdAt).toLocaleString()} · ID {scan.id.slice(0, 12)}…</div></div>
        <button aria-label="Close" onClick={onClose} className="text-slate-400 hover:text-slate-700"><X/></button>
      </div>
      {imageError && <p className="text-xs text-slate-400 mb-3">The stored image could not be loaded.</p>}
      <ScanResultPanel scan={scan} imageUrl={imageUrl} compact/>
      {scan.imageSha256 && <p className="text-[11px] text-slate-400 mt-4 break-all">Image SHA-256: <code>{scan.imageSha256}</code></p>}
    </div>
  </div>;
}
