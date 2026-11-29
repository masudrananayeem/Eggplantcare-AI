import { useEffect, useRef, useState, type FormEvent } from "react";
import { Sprout, X } from "lucide-react";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { auth, createUserProfile, PROFILE_LIMITS } from "@eggplant/shared";
import { Field } from "./ui";

export const emptyProfile = { fullName: "", phone: "", location: "", farmSize: "", cropVariety: "", bio: "" };

/** Turns Firebase Auth error codes into plain messages. */
export function authMessage(error: unknown): string {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: unknown }).code) : "";
  const map: Record<string, string> = {
    "auth/invalid-credential": "Email or password is incorrect.",
    "auth/wrong-password": "Email or password is incorrect.",
    "auth/user-not-found": "Email or password is incorrect.",
    "auth/email-already-in-use": "An account with this email already exists. Try signing in.",
    "auth/weak-password": "Choose a stronger password (at least 6 characters).",
    "auth/invalid-email": "Enter a valid email address.",
    "auth/too-many-requests": "Too many attempts. Wait a few minutes and try again.",
    "auth/network-request-failed": "Network problem. Check your connection and try again."
  };
  return map[code] || (error instanceof Error ? error.message : "Authentication failed.");
}

export function AuthDialog({ mode, onModeChange, onClose }: { mode: "signin" | "signup"; onModeChange: (m: "signin" | "signup") => void; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [signup, setSignup] = useState(emptyProfile);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, mode]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (mode === "signup" && password !== confirm) { setMessage({ tone: "error", text: "Passwords do not match." }); return; }
    if (!auth) { setMessage({ tone: "error", text: "Firebase is not configured yet. Add your Firebase settings in frontend/.env to enable accounts." }); return; }
    setBusy(true);
    try {
      if (mode === "signin") await signInWithEmailAndPassword(auth, email.trim(), password);
      else {
        const credential = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (signup.fullName.trim()) await updateProfile(credential.user, { displayName: signup.fullName.trim() });
        await createUserProfile(credential.user, signup);
      }
      onClose();
    } catch (err) {
      setMessage({
        tone: "error",
        text: auth?.currentUser && mode === "signup"
          ? `Account created, but profile setup needs attention. Open My profile and save your details again. (${authMessage(err)})`
          : authMessage(err)
      });
    } finally { setBusy(false); }
  }

  async function resetPassword() {
    if (!auth || !email.trim()) { setMessage({ tone: "error", text: "Enter your email address first." }); return; }
    try { await sendPasswordResetEmail(auth, email.trim()); setMessage({ tone: "ok", text: "If an account exists for this email, a reset link has been sent." }); }
    catch (err) { setMessage({ tone: "error", text: authMessage(err) }); }
  }

  const set = (key: keyof typeof emptyProfile) => (v: string) => setSignup(p => ({ ...p, [key]: v }));

  return <div className="fixed inset-0 z-50 bg-[#102319]/60 backdrop-blur-sm grid place-items-center p-3 overflow-y-auto" onClick={onClose}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="account-dialog-title" className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-6 md:p-8 my-auto" onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3"><div className="w-12 h-12 rounded-2xl bg-mint text-forest grid place-items-center"><Sprout/></div><div><div className="font-extrabold text-lg">EggplantCare AI</div><div className="text-xs text-slate-400">Eggplant leaf screening workspace</div></div></div>
        <button type="button" aria-label="Close account dialog" onClick={onClose} className="text-slate-400 hover:text-slate-700"><X/></button>
      </div>
      <h2 id="account-dialog-title" className="font-extrabold text-2xl mt-6">{mode === "signin" ? "Welcome back" : "Create your grower account"}</h2>
      <p className="text-sm text-slate-500 mt-2">{mode === "signin" ? "Sign in to analyze leaves and see your saved scans." : "Only email and password are required. Farm details are optional."}</p>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        {mode === "signup" && <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Full name" value={signup.fullName} onChange={set("fullName")} placeholder="Your name" maxLength={PROFILE_LIMITS.fullName} autoComplete="name"/>
          <Field label="Phone number" value={signup.phone} onChange={set("phone")} placeholder="+880 1XXXXXXXXX" maxLength={PROFILE_LIMITS.phone} autoComplete="tel"/>
          <Field label="District / Location" value={signup.location} onChange={set("location")} placeholder="e.g. Gazipur, Bangladesh" maxLength={PROFILE_LIMITS.location}/>
          <Field label="Farm size" value={signup.farmSize} onChange={set("farmSize")} placeholder="e.g. 20 decimals" maxLength={PROFILE_LIMITS.farmSize}/>
          <Field label="Eggplant variety" value={signup.cropVariety} onChange={set("cropVariety")} placeholder="e.g. BARI Begun-8" maxLength={PROFILE_LIMITS.cropVariety}/>
        </div>}
        <Field label="Email address" value={email} onChange={setEmail} type="email" placeholder="you@example.com" required autoComplete="email"/>
        <Field label="Password" value={password} onChange={setPassword} type="password" placeholder={mode === "signup" ? "At least 6 characters" : "Your password"} required autoComplete={mode === "signup" ? "new-password" : "current-password"}/>
        {mode === "signup" && <Field label="Confirm password" value={confirm} onChange={setConfirm} type="password" placeholder="Re-enter your password" required autoComplete="new-password"/>}
        {mode === "signin" && <button type="button" className="text-sm text-leaf font-bold" onClick={() => void resetPassword()}>Forgot password?</button>}
        {message && <p role="alert" className={`text-sm rounded-xl p-3 ${message.tone === "ok" ? "text-forest bg-mint" : "text-rose-700 bg-rose-50"}`}>{message.text}</p>}
        <button disabled={busy} className="btn-primary w-full mt-1">{busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create my account"}</button>
      </form>
      <p className="text-sm text-slate-500 text-center mt-5">{mode === "signin" ? "New to EggplantCare?" : "Already have an account?"} <button className="text-leaf font-bold" onClick={() => { onModeChange(mode === "signin" ? "signup" : "signin"); setMessage(null); }}>{mode === "signin" ? "Create account" : "Sign in"}</button></p>
      <p className="text-xs text-slate-400 mt-4 text-center">Credentials are handled by Firebase Authentication. Leaf photos are private to your account — see “About the model” for how data is used.</p>
    </div>
  </div>;
}
