import { useEffect, useRef, useState, type FormEvent } from "react";
import { Sprout, X } from "lucide-react";
import { createUserWithEmailAndPassword, sendPasswordResetEmail, signInWithEmailAndPassword, updateProfile } from "firebase/auth";
import { auth, createUserProfile, PROFILE_LIMITS } from "@eggplant/shared";
import { Field } from "./ui";
import { useI18n, type MessageKey } from "../i18n";

export const emptyProfile = { fullName: "", phone: "", location: "", farmSize: "", cropVariety: "", bio: "" };

/** Firebase Auth error code → message key. */
export function authMessageKey(error: unknown): MessageKey | null {
  const code = typeof error === "object" && error && "code" in error ? String((error as { code: unknown }).code) : "";
  const map: Record<string, MessageKey> = {
    "auth/invalid-credential": "auth.err.invalid",
    "auth/wrong-password": "auth.err.invalid",
    "auth/user-not-found": "auth.err.invalid",
    "auth/email-already-in-use": "auth.err.exists",
    "auth/weak-password": "auth.err.weak",
    "auth/invalid-email": "auth.err.email",
    "auth/too-many-requests": "auth.err.many",
    "auth/network-request-failed": "auth.err.network"
  };
  return map[code] || null;
}

export function AuthDialog({ mode, onModeChange, onClose }: { mode: "signin" | "signup"; onModeChange: (m: "signin" | "signup") => void; onClose: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [signup, setSignup] = useState(emptyProfile);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "error" | "ok"; text: string } | null>(null);
  const dialogRef = useRef<HTMLDivElement>(null);
  const { t } = useI18n();
  const authMessage = (error: unknown) => { const key = authMessageKey(error); return key ? t(key) : error instanceof Error ? error.message : t("auth.err.generic"); };

  useEffect(() => {
    dialogRef.current?.querySelector<HTMLInputElement>("input")?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, mode]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setMessage(null);
    if (mode === "signup" && password !== confirm) { setMessage({ tone: "error", text: t("auth.mismatch") }); return; }
    if (!auth) { setMessage({ tone: "error", text: t("auth.noFirebase") }); return; }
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
          ? `${t("auth.partial")} (${authMessage(err)})`
          : authMessage(err)
      });
    } finally { setBusy(false); }
  }

  async function resetPassword() {
    if (!auth || !email.trim()) { setMessage({ tone: "error", text: t("auth.emailFirst") }); return; }
    try { await sendPasswordResetEmail(auth, email.trim()); setMessage({ tone: "ok", text: t("auth.resetSent") }); }
    catch (err) { setMessage({ tone: "error", text: authMessage(err) }); }
  }

  const set = (key: keyof typeof emptyProfile) => (v: string) => setSignup(p => ({ ...p, [key]: v }));

  return <div className="fixed inset-0 z-50 bg-[#102319]/60 backdrop-blur-sm grid place-items-center p-3 overflow-y-auto" onClick={onClose}>
    <div ref={dialogRef} role="dialog" aria-modal="true" aria-labelledby="account-dialog-title" className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl p-6 md:p-8 my-auto" onClick={e => e.stopPropagation()}>
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3"><div className="w-12 h-12 rounded-2xl bg-mint text-forest grid place-items-center"><Sprout/></div><div><div className="font-extrabold text-lg">EggplantCare AI</div><div className="text-xs text-slate-400">{t("auth.sub")}</div></div></div>
        <button type="button" aria-label={t("close")} onClick={onClose} className="text-slate-400 hover:text-slate-700"><X/></button>
      </div>
      <h2 id="account-dialog-title" className="font-extrabold text-2xl mt-6">{mode === "signin" ? t("auth.welcome") : t("auth.create")}</h2>
      <p className="text-sm text-slate-500 mt-2">{mode === "signin" ? t("auth.signinLead") : t("auth.signupLead")}</p>
      <form className="mt-5 space-y-4" onSubmit={submit}>
        {mode === "signup" && <div className="grid sm:grid-cols-2 gap-3">
          <Field label={t("f.fullName")} value={signup.fullName} onChange={set("fullName")} placeholder={t("f.fullNamePh")} maxLength={PROFILE_LIMITS.fullName} autoComplete="name"/>
          <Field label={t("f.phone")} value={signup.phone} onChange={set("phone")} placeholder="+880 1XXXXXXXXX" maxLength={PROFILE_LIMITS.phone} autoComplete="tel"/>
          <Field label={t("f.location")} value={signup.location} onChange={set("location")} placeholder={t("f.locationPh")} maxLength={PROFILE_LIMITS.location}/>
          <Field label={t("f.farmSize")} value={signup.farmSize} onChange={set("farmSize")} placeholder={t("f.farmSizePh")} maxLength={PROFILE_LIMITS.farmSize}/>
          <Field label={t("f.variety")} value={signup.cropVariety} onChange={set("cropVariety")} placeholder={t("f.varietyPh")} maxLength={PROFILE_LIMITS.cropVariety}/>
        </div>}
        <Field label={t("f.email")} value={email} onChange={setEmail} type="email" placeholder="you@example.com" required autoComplete="email"/>
        <Field label={t("f.password")} value={password} onChange={setPassword} type="password" placeholder={mode === "signup" ? t("f.passwordNew") : t("f.passwordCur")} required autoComplete={mode === "signup" ? "new-password" : "current-password"}/>
        {mode === "signup" && <Field label={t("f.confirm")} value={confirm} onChange={setConfirm} type="password" placeholder={t("f.confirmPh")} required autoComplete="new-password"/>}
        {mode === "signin" && <button type="button" className="text-sm text-leaf font-bold" onClick={() => void resetPassword()}>{t("auth.forgot")}</button>}
        {message && <p role="alert" className={`text-sm rounded-xl p-3 ${message.tone === "ok" ? "text-forest bg-mint" : "text-rose-700 bg-rose-50"}`}>{message.text}</p>}
        <button disabled={busy} className="btn-primary w-full mt-1">{busy ? t("auth.wait") : mode === "signin" ? t("auth.signIn") : t("auth.createBtn")}</button>
      </form>
      <p className="text-sm text-slate-500 text-center mt-5">{mode === "signin" ? t("auth.newHere") : t("auth.have")} <button className="text-leaf font-bold" onClick={() => { onModeChange(mode === "signin" ? "signup" : "signin"); setMessage(null); }}>{mode === "signin" ? t("auth.createLink") : t("auth.signIn")}</button></p>
      <p className="text-xs text-slate-400 mt-4 text-center">{t("auth.foot")}</p>
    </div>
  </div>;
}
