import { useEffect, useState, type FormEvent } from "react";
import { Save, UserRound } from "lucide-react";
import { updateProfile, type User } from "firebase/auth";
import { auth, getUserProfile, PROFILE_LIMITS, updateUserProfile, uploadProfilePhoto } from "@eggplant/shared";
import { Field, PageHeading } from "../components/ui";
import { emptyProfile } from "../components/AuthDialog";
import { useI18n } from "../i18n";

export default function ProfilePage({ user, onSignIn }: { user: User | null; onSignIn: () => void }) {
  const [profile, setProfile] = useState({ ...emptyProfile, profilePhotoUrl: "" });
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const { t } = useI18n();

  useEffect(() => {
    let live = true;
    if (!user) { setProfile({ ...emptyProfile, profilePhotoUrl: "" }); setLoading(false); return; }
    setLoading(true); setError("");
    getUserProfile(user.uid).then(p => {
      if (!live) return;
      setProfile(p
        ? { fullName: p.fullName || user.displayName || "", phone: p.phone || "", location: p.location || "", farmSize: p.farmSize || "", cropVariety: p.cropVariety || "", bio: p.bio || "", profilePhotoUrl: p.profilePhotoUrl || user.photoURL || "" }
        : { ...emptyProfile, fullName: user.displayName || "", profilePhotoUrl: user.photoURL || "" });
    }).catch(e => { if (live) setError(e instanceof Error ? e.message : "Could not load profile."); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [user?.uid]);

  async function save(e: FormEvent) {
    e.preventDefault(); setMessage(""); setError("");
    if (!user) return;
    setSaving(true);
    try {
      const { profilePhotoUrl: _photo, ...details } = profile;
      await updateUserProfile(user.uid, details);
      if (auth?.currentUser && profile.fullName.trim()) await updateProfile(auth.currentUser, { displayName: profile.fullName.trim() });
      setMessage(t("prof.saved"));
    } catch (err) { setError(err instanceof Error ? err.message : "Could not save profile."); }
    finally { setSaving(false); }
  }

  async function changePhoto(file?: File) {
    if (!file || !user) return;
    setPhotoBusy(true); setMessage(""); setError("");
    try {
      const url = await uploadProfilePhoto(user.uid, file);
      setProfile(p => ({ ...p, profilePhotoUrl: url }));
      if (auth?.currentUser) await updateProfile(auth.currentUser, { photoURL: url });
      setMessage(t("prof.photoSaved"));
    } catch (err) { setError(err instanceof Error ? err.message : "Could not upload profile photo."); }
    finally { setPhotoBusy(false); }
  }

  const set = (key: keyof typeof emptyProfile) => (v: string) => setProfile(p => ({ ...p, [key]: v }));

  return <div className="max-w-4xl mx-auto space-y-6">
    <PageHeading eyebrow={t("prof.eyebrow")} title={t("prof.title")} text={t("prof.lead")}/>
    {!user ? <div className="panel p-8 text-center">
      <div className="w-14 h-14 rounded-2xl bg-mint text-forest grid place-items-center mx-auto"><UserRound/></div>
      <h2 className="font-bold text-lg mt-4">{t("prof.signIn")}</h2>
      <button className="btn-primary mt-4" onClick={onSignIn}>{t("header.signIn")}</button>
    </div> : <form onSubmit={save} className="panel p-6 md:p-8">
      <div className="flex flex-wrap items-center gap-4 pb-6 border-b border-slate-100">
        <div className="w-20 h-20 rounded-2xl bg-mint text-forest grid place-items-center text-2xl font-extrabold overflow-hidden">{profile.profilePhotoUrl ? <img src={profile.profilePhotoUrl} alt="Profile" className="w-full h-full object-cover"/> : profile.fullName?.[0]?.toUpperCase() || user.email?.[0]?.toUpperCase() || "U"}</div>
        <div className="flex-1 min-w-0"><h2 className="font-bold text-lg">{profile.fullName || t("prof.yours")}</h2><p className="text-sm text-slate-400 truncate">{user.email}</p></div>
        <label className="btn-secondary text-sm cursor-pointer">{photoBusy ? t("prof.uploading") : t("prof.photo")}<input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" disabled={photoBusy} onChange={e => { void changePhoto(e.target.files?.[0]); e.currentTarget.value = ""; }}/></label>
      </div>
      {loading && <p className="text-sm text-slate-400 mt-4">{t("prof.loading")}</p>}
      <div className="grid sm:grid-cols-2 gap-4 mt-6">
        <Field label={t("f.fullName")} value={profile.fullName} onChange={set("fullName")} placeholder={t("f.fullNamePh")} maxLength={PROFILE_LIMITS.fullName} autoComplete="name"/>
        <Field label={t("f.phone")} value={profile.phone} onChange={set("phone")} placeholder="+880 1XXXXXXXXX" maxLength={PROFILE_LIMITS.phone} autoComplete="tel"/>
        <Field label={t("f.location")} value={profile.location} onChange={set("location")} placeholder={t("f.locationPh")} maxLength={PROFILE_LIMITS.location}/>
        <Field label={t("f.farmSize")} value={profile.farmSize} onChange={set("farmSize")} placeholder={t("f.farmSizePh")} maxLength={PROFILE_LIMITS.farmSize}/>
        <Field label={t("f.variety")} value={profile.cropVariety} onChange={set("cropVariety")} placeholder={t("f.varietyPh")} maxLength={PROFILE_LIMITS.cropVariety}/>
        <div className="sm:col-span-2"><label className="block text-sm font-semibold mb-1.5" htmlFor="bio">{t("prof.bio")}</label><textarea id="bio" className="field min-h-[110px]" maxLength={PROFILE_LIMITS.bio} value={profile.bio} onChange={e => set("bio")(e.target.value)} placeholder={t("prof.bioPh")}/></div>
      </div>
      {message && <p className="text-sm text-leaf bg-mint rounded-xl p-3 mt-4">{message}</p>}
      {error && <p role="alert" className="text-sm text-rose-700 bg-rose-50 rounded-xl p-3 mt-4">{error}</p>}
      <div className="flex justify-end mt-5"><button disabled={saving || loading || photoBusy} className="btn-primary flex items-center gap-2"><Save size={16}/>{saving ? t("prof.saving") : t("prof.save")}</button></div>
    </form>}
  </div>;
}
