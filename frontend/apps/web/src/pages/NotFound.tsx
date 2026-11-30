import { NavLink } from "react-router-dom";
import { useI18n } from "../i18n";

export default function NotFound() {
  const { t } = useI18n();
  return <div className="panel max-w-xl mx-auto p-10 text-center">
    <div className="text-5xl font-extrabold text-leaf">404</div>
    <h1 className="text-2xl font-extrabold mt-3">{t("nf.title")}</h1>
    <p className="text-sm text-slate-500 mt-2">{t("nf.text")}</p>
    <NavLink to="/" className="btn-primary inline-flex mt-6">{t("nf.back")}</NavLink>
  </div>;
}
