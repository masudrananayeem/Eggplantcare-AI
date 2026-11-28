import { useCallback, useEffect, useMemo, useState, type FormEvent, type ReactNode } from "react";
import {
  Activity, AlertCircle, BarChart3, CheckCircle2, ChevronLeft, ChevronRight,
  Database, Leaf, LoaderCircle, LogIn, LogOut, RefreshCw, ScanLine,
  Search, ShieldAlert, ShieldCheck, Users, Wifi, WifiOff
} from "lucide-react";
import { getIdTokenResult, onAuthStateChanged, signInWithEmailAndPassword, signOut, type User } from "firebase/auth";
import { auth, firebaseConfigured, getAdminOverview, getAdminScansPage, checkHealth, type AdminScanCursor } from "@eggplant/shared";
import type { ScanResult } from "@eggplant/shared";

type AdminOverview = Awaited<ReturnType<typeof getAdminOverview>>;
type AdminScan = ScanResult & { userId: string };
type AiState = "checking" | "offline" | "unconfigured" | "configured";

export default function App() {
  const [user, setUser] = useState<User | null>(null);
  const [ready, setReady] = useState(!firebaseConfigured);
  const [adminAccess, setAdminAccess] = useState<"checking" | "allowed" | "denied">("checking");
  const [preview, setPreview] = useState(false);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [scans, setScans] = useState<AdminScan[]>([]);
  const [cursor, setCursor] = useState<AdminScanCursor | null>(null);
  const [cursorHistory, setCursorHistory] = useState<AdminScanCursor[]>([]);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [aiStatus, setAiStatus] = useState<AiState>("checking");
  const [apiOnline, setApiOnline] = useState<boolean | null>(null);
  const [databaseConfigured, setDatabaseConfigured] = useState<boolean | null>(null);
  const [search, setSearch] = useState("");
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);

  useEffect(() => {
    if (!auth) return;
    return onAuthStateChanged(auth, nextUser => {
      setUser(nextUser);
      setReady(true);
      setAdminAccess(nextUser ? "checking" : "denied");
      setOverview(null);
      setScans([]);
      setCursor(null);
      setCursorHistory([]);
    });
  }, []);

  useEffect(() => {
    let active = true;
    checkHealth()
      .then(result => {
        if (!active) return;
        setApiOnline(Boolean(result.ok));
        setDatabaseConfigured(Boolean(result.databaseConfigured));
        setAiStatus(!result.ok ? "offline" : result.aiConfigured ? "configured" : "unconfigured");
      })
      .catch(() => {
        if (active) { setApiOnline(false); setDatabaseConfigured(false); setAiStatus("offline"); }
      });
    return () => { active = false; };
  }, []);

  useEffect(() => {
    let active = true;
    if (!user) { setAdminAccess("denied"); return; }
    setAdminAccess("checking");
    getIdTokenResult(user, true)
      .then(token => {
        if (active) setAdminAccess(token.claims.admin === true ? "allowed" : "denied");
      })
      .catch(() => { if (active) setAdminAccess("denied"); });
    return () => { active = false; };
  }, [user]);

  const load = useCallback(async (nextCursor?: AdminScanCursor, append = false) => {
    if (preview || !user || adminAccess !== "allowed") return;
    setBusy(true);
    setError("");
    try {
      const [summary, page] = await Promise.all([
        getAdminOverview(),
        getAdminScansPage(nextCursor)
      ]);
      // Do not let a late response repopulate private data after sign-out/account switch.
      if (auth?.currentUser?.uid !== user.uid) return;
      setOverview(summary);
      setScans(page.scans);
      setCursor(page.nextCursor);
      setHasMore(Boolean(page.nextCursor));
      setLastUpdated(new Date());
    } catch (reason) {
      if (auth?.currentUser?.uid !== user.uid) return;
      const message = reason instanceof Error ? reason.message : "Could not load admin data.";
      setError(message);
      if (!append) { setOverview(null); setScans([]); setCursor(null); setHasMore(false); }
    } finally {
      setBusy(false);
    }
  }, [adminAccess, preview, user]);

  useEffect(() => {
    if (adminAccess === "allowed" && user) void load();
  }, [adminAccess, user, load]);

  async function login(event: FormEvent) {
    event.preventDefault();
    if (!auth) { setError("Firebase is not configured. Add the frontend environment variables first."); return; }
    setBusy(true); setError("");
    try { await signInWithEmailAndPassword(auth, email.trim(), password); setPassword(""); }
    catch (reason) { setError(reason instanceof Error ? reason.message : "Sign in failed."); }
    finally { setBusy(false); }
  }

  async function logout() {
    if (!auth) return;
    setBusy(true);
    try { await signOut(auth); setPreview(false); }
    catch { setError("Sign out failed. Please try again."); }
    finally { setBusy(false); }
  }

  async function nextPage() {
    if (!cursor || busy) return;
    setCursorHistory(history => [...history, cursor]);
    await load(cursor, false);
  }

  async function previousPage() {
    if (busy || !cursorHistory.length) return;
    const history = cursorHistory.slice(0, -1);
    const previousCursor = history.length ? history[history.length - 1] : undefined;
    setCursorHistory(history);
    await load(previousCursor, false);
  }

  const visibleScans = useMemo(() => {
    const term = search.trim().toLowerCase();
    if (!term) return scans;
    return scans.filter(scan => scan.disease.toLowerCase().includes(term) || scan.userId.toLowerCase().includes(term));
  }, [scans, search]);

  if (!ready) return <FullScreen><LoaderCircle className="animate-spin" size={24}/> Checking administrator session…</FullScreen>;

  if (!user && !preview) return <div className="login-shell">
    <form onSubmit={login} className="login-card">
      <div className="brand-mark"><ShieldCheck size={27}/></div>
      <p className="eyebrow">EGGPLANTCARE AI · SECURE ACCESS</p>
      <h1>Admin console</h1>
      <p className="muted">Sign in with an account that has the administrator custom claim.</p>
      <label htmlFor="admin-email">Email address</label>
      <input id="admin-email" type="email" autoComplete="username" value={email} onChange={event => setEmail(event.target.value)} placeholder="admin@example.com" required/>
      <label htmlFor="admin-password">Password</label>
      <input id="admin-password" type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} placeholder="Your password" required/>
      {error && <ErrorBanner message={error}/>}
      <button className="primary-btn login-submit" disabled={busy} type="submit"><LogIn size={17}/>{busy ? "Signing in…" : "Sign in securely"}</button>
      <div className="login-foot"><ShieldCheck size={15}/> Access is verified using Firebase Auth custom claims and Firestore Rules.</div>
      <button type="button" className="text-btn preview-link" onClick={() => { setPreview(true); setError(""); }}>Preview interface (sample-free)</button>
    </form>
  </div>;

  if (user && adminAccess === "checking" && !preview) return <FullScreen><LoaderCircle className="animate-spin" size={24}/> Verifying admin permission…</FullScreen>;
  if (user && adminAccess === "denied" && !preview) return <div className="login-shell"><div className="login-card access-card">
    <div className="denied-mark"><ShieldAlert size={28}/></div><p className="eyebrow">ACCESS RESTRICTED</p><h1>Admin permission required</h1>
    <p className="muted">This account is signed in, but it does not have the <code>admin: true</code> custom claim. No admin data has been loaded.</p>
    <button className="primary-btn login-submit" onClick={() => void logout()}><LogOut size={17}/> Sign out</button>
  </div></div>;

  return <div className="admin-app">
    <header className="topbar">
      <div className="brand"><div className="brand-mark small"><Leaf size={22}/></div><div><strong>EggplantCare AI</strong><span>ADMINISTRATION</span></div></div>
      <div className="top-actions"><span className={`session-pill ${preview ? "preview-pill" : "live-pill"}`}><span className="status-dot"/>{preview ? "Preview mode" : "Verified admin"}</span><span className="account-email">{preview ? "Read-only preview" : user?.email}</span>{!preview && <button className="quiet-btn" onClick={() => void logout()} disabled={busy}><LogOut size={16}/> Sign out</button>}{preview && <button className="quiet-btn" onClick={() => setPreview(false)}>Exit preview</button>}</div>
    </header>

    <main className="dashboard-wrap">
      {preview && <div className="preview-notice"><AlertCircle size={18}/> Preview mode: no real account, user, or scan data is displayed. Sign in with an authorized admin account to view live information.</div>}
      <section className="page-heading"><div><p className="eyebrow">PLATFORM CONTROL CENTER</p><h1>Admin dashboard</h1><p className="muted">A live overview of platform activity and AI service health.</p></div>
        {!preview && <div className="refresh-area"><button className="primary-btn" disabled={busy} onClick={() => { setCursorHistory([]); void load(); }}><RefreshCw size={16} className={busy ? "spin" : ""}/>{busy ? "Refreshing…" : "Refresh data"}</button>{lastUpdated && <span className="updated-label">Updated {lastUpdated.toLocaleTimeString()}</span>}</div>}
      </section>

      {error && <ErrorBanner message={error}/>}

      <section className="metric-grid" aria-label="Platform metrics">
        <Metric icon={<Users/>} label="Registered users" value={preview ? "—" : formatNumber(overview?.users)} hint="Firebase user profiles"/>
        <Metric icon={<ScanLine/>} label="Total scans" value={preview ? "—" : formatNumber(overview?.scans)} hint="Saved scan records"/>
        <Metric icon={<BarChart3/>} label="Disease categories" value={preview ? "—" : formatNumber(overview?.diseaseBreakdown.length)} hint="In latest 100 scans"/>
        <Metric icon={apiOnline ? <Wifi/> : <WifiOff/>} label="Backend API" value={preview ? "—" : apiOnline === null ? "Checking" : apiOnline ? "Online" : "Offline"} hint="Worker health endpoint" status={apiOnline === null ? "neutral" : apiOnline ? "good" : "bad"}/>
        <Metric icon={<Activity/>} label="AI inference" value={preview ? "—" : aiStatus === "checking" ? "Checking" : aiStatus === "configured" ? "Configured" : aiStatus === "unconfigured" ? "Not configured" : "Unavailable"} hint="Endpoint configuration" status={aiStatus === "configured" ? "good" : aiStatus === "checking" ? "neutral" : "warn"}/>
        <Metric icon={<Database/>} label="Database writes" value={preview ? "—" : databaseConfigured === null ? "Checking" : databaseConfigured ? "Configured" : "Not configured"} hint="Worker → Firestore" status={databaseConfigured === null ? "neutral" : databaseConfigured ? "good" : "bad"}/>
      </section>

      <section className="content-grid">
        <article className="panel breakdown-panel">
          <div className="panel-heading"><div><h2>Disease breakdown</h2><p>Classification distribution from recent records</p></div><span className="subtle-icon"><BarChart3 size={19}/></span></div>
          {!preview && overview && <p className="sample-note">Based on the latest {overview.sampleSize} of {formatNumber(overview.scans)} scans</p>}
          {preview ? <EmptyState icon={<Database/>} title="Live data hidden" text="Sign in as an administrator to see classification data."/> : !overview && busy ? <LoadingState/> : !overview?.diseaseBreakdown.length ? <EmptyState icon={<Database/>} title="No classifications yet" text="Disease distribution will appear after scans are saved."/> : <div className="breakdown-list">{overview.diseaseBreakdown.map(item => {
            const percent = overview.sampleSize ? Math.round(item.count / overview.sampleSize * 100) : 0;
            return <div className="breakdown-item" key={item.name}><div className="breakdown-meta"><span>{item.name}</span><strong>{item.count} <small>({percent}%)</small></strong></div><div className="progress-track"><div className="progress-fill" style={{ width: `${percent}%` }}/></div></div>;
          })}</div>}
        </article>

        <article className="panel scans-panel">
          <div className="panel-heading scans-heading"><div><h2>Latest scan records</h2><p>Newest saved platform activity</p></div><span className="record-count">{preview ? "—" : `${scans.length} loaded`}</span></div>
          <div className="table-tools"><div className="search-box"><Search size={16}/><input aria-label="Search loaded scans" value={search} onChange={event => setSearch(event.target.value)} placeholder="Search disease or user ID" disabled={preview}/></div><span className="table-caption">20 records per page</span></div>
          <div className="table-scroll"><table><thead><tr><th scope="col">Disease</th><th scope="col">User ID</th><th scope="col">Confidence</th><th scope="col">Date & time</th></tr></thead><tbody>
            {preview ? <tr><td colSpan={4}><EmptyState title="No preview data" text="Real records are never fabricated in preview mode."/></td></tr> : visibleScans.map(scan => <tr key={scan.id}><td><span className="disease-cell">{scan.disease || "Unclassified"}</span></td><td><span className="uid-cell" title={scan.userId}>{scan.userId ? `${scan.userId.slice(0, 8)}…` : "—"}</span></td><td><span className="confidence-pill">{Number.isFinite(scan.confidence) ? `${Math.round(scan.confidence * 100)}%` : "—"}</span></td><td className="date-cell">{formatDate(scan.createdAt)}</td></tr>)}
            {!preview && !busy && visibleScans.length === 0 && <tr><td colSpan={4}><EmptyState title={search ? "No matching scans" : "No scan records"} text={search ? "Try another disease name or user ID." : "New saved scans will appear here."}/></td></tr>}
          </tbody></table></div>
          {!preview && <div className="pagination"><span>Page {cursorHistory.length + 1}{search ? " · filtering loaded records" : ""}</span><div><button className="page-btn" disabled={busy || cursorHistory.length === 0} onClick={() => void previousPage()}><ChevronLeft size={16}/> Previous</button><button className="page-btn" disabled={busy || !hasMore || Boolean(search)} onClick={() => void nextPage()}>Next <ChevronRight size={16}/></button></div></div>}
        </article>
      </section>

      <section className="security-panel"><div className="security-icon"><ShieldCheck size={22}/></div><div><h3>Security & access control</h3><p>Admin access requires a Firebase Authentication custom claim <code>admin: true</code>. Firestore Security Rules enforce this on every protected read. Hiding controls in the browser is not treated as a security boundary.</p></div><CheckCircle2 className="security-check" size={20}/></section>
      <footer className="dashboard-footer"><span>EggplantCare AI · Admin console</span><span>{apiOnline ? "Backend reachable" : apiOnline === false ? "Backend unreachable" : "Checking backend"}</span></footer>
    </main>
  </div>;
}

function Metric({ icon, label, value, hint, status = "neutral" }: { icon: ReactNode; label: string; value: string; hint: string; status?: "neutral" | "good" | "bad" | "warn" }) {
  return <article className="metric-card"><div className="metric-top"><span>{label}</span><span className="metric-icon">{icon}</span></div><div className="metric-value">{value}</div><div className={`metric-hint ${status}`}><span className="tiny-dot"/>{hint}</div></article>;
}
function ErrorBanner({ message }: { message: string }) { return <div className="error-banner" role="alert"><AlertCircle size={18}/><span>{message}</span></div>; }
function EmptyState({ icon, title, text }: { icon?: ReactNode; title: string; text: string }) { return <div className="empty-state">{icon && <span className="empty-icon">{icon}</span>}<strong>{title}</strong><span>{text}</span></div>; }
function LoadingState() { return <div className="loading-state"><LoaderCircle className="spin" size={20}/> Loading report…</div>; }
function FullScreen({ children }: { children: ReactNode }) { return <div className="fullscreen-state">{children}</div>; }
function formatNumber(value?: number) { return value === undefined ? "—" : new Intl.NumberFormat().format(value); }
function formatDate(value?: string) { const date = value ? new Date(value) : null; return date && !Number.isNaN(date.getTime()) ? date.toLocaleString([], { dateStyle: "medium", timeStyle: "short" }) : "—"; }
