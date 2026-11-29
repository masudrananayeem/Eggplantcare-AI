import { NavLink } from "react-router-dom";

export default function NotFound() {
  return <div className="panel max-w-xl mx-auto p-10 text-center">
    <div className="text-5xl font-extrabold text-leaf">404</div>
    <h1 className="text-2xl font-extrabold mt-3">Page not found</h1>
    <p className="text-sm text-slate-500 mt-2">This page may have moved or the address is incorrect.</p>
    <NavLink to="/" className="btn-primary inline-flex mt-6">Back to overview</NavLink>
  </div>;
}
