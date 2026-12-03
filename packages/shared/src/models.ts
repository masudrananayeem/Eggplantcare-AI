/** Display helpers for registered models (shared by the web app and the admin console). */
import { ENSEMBLE_MEMBERS, FUSION_LABELS } from "./thesis";
import type { RegisteredModel } from "./types";

export const KNOWN_BACKBONES = ENSEMBLE_MEMBERS.map(m => m.id) as string[];

export function backboneLabel(id: string): string {
  return ENSEMBLE_MEMBERS.find(m => m.id === id)?.label || id;
}
export function membersLabel(members: string[] | undefined | null): string {
  return (members || []).map(backboneLabel).join(", ");
}
export function fusionLabel(method: string | null | undefined): string {
  return method ? FUSION_LABELS[method] || method : "—";
}
/** Thesis metrics are stored as percentages (e.g. 74.95). */
export function metric(value: number | null | undefined, digits = 2): string {
  return typeof value === "number" && Number.isFinite(value) ? `${value.toFixed(digits)}%` : "—";
}
/** Short one-line summary, e.g. "BI-EDE T3 Uniform Ensemble · v1.0.0". */
export function modelTitle(model: Pick<RegisteredModel, "name" | "version"> | null | undefined): string {
  if (!model) return "";
  return model.version ? `${model.name} · v${model.version}` : model.name;
}
