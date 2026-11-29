import { CLASSES, CLASS_ORDER, ENSEMBLE_MEMBERS, REVIEW_RULES, type ClassId } from "./thesis";
import type { ScanResult } from "./types";

export type ReviewFlag = { id: "low_probability" | "disagreement" | "legacy" | "test_model"; label: string; detail: string };

export function classLabel(classId: string): string {
  return (CLASSES as Record<string, { label: string }>)[classId]?.label || classId;
}
export function classTone(classId: string): "good" | "warn" | "bad" | "neutral" {
  return (CLASSES as Record<string, { tone: "good" | "warn" | "bad" }>)[classId]?.tone || "neutral";
}
export function memberLabel(name: string): string {
  return ENSEMBLE_MEMBERS.find(m => m.id === name)?.label || name;
}

export function argmaxClass(probabilities: Record<string, number>): string {
  let best = CLASS_ORDER[0] as string;
  for (const id of CLASS_ORDER) if ((probabilities[id] ?? -1) > (probabilities[best] ?? -1)) best = id;
  return best;
}

/** Fused probability per class; falls back to topPredictions for legacy records. */
export function probabilityRows(scan: ScanResult): { classId: ClassId; label: string; probability: number | null }[] {
  return CLASS_ORDER.map(id => {
    const fromVector = scan.probabilities?.[id];
    const fromTop = scan.topPredictions?.find(p => p.classId === id)?.confidence;
    const probability = typeof fromVector === "number" ? fromVector : typeof fromTop === "number" ? fromTop : null;
    return { classId: id, label: CLASSES[id].label, probability };
  });
}

/** Display-only advisory flags (see REVIEW_RULES — not calibrated, not thesis results). */
export function reviewFlags(scan: ScanResult): ReviewFlag[] {
  const flags: ReviewFlag[] = [];
  if (scan.model?.dummy) {
    flags.push({ id: "test_model", label: "Test model", detail: "A dummy plumbing-test model produced this result. It is meaningless." });
  }
  if (scan.confidence < REVIEW_RULES.lowTopProbability) {
    flags.push({
      id: "low_probability",
      label: "Low top probability",
      detail: `The highest class probability is below ${Math.round(REVIEW_RULES.lowTopProbability * 100)}%. Treat the result as uncertain.`
    });
  }
  const members = scan.members || [];
  if (REVIEW_RULES.flagMemberDisagreement && members.length > 1) {
    const votes = new Set(members.map(m => argmaxClass(m.probabilities)));
    if (votes.size > 1) flags.push({ id: "disagreement", label: "Models disagree", detail: "The three backbones did not all choose the same class." });
  }
  if (!scan.probabilities && scan.contractVersion !== "bi-ede-inference/2") {
    flags.push({ id: "legacy", label: "Limited detail", detail: "This record was saved without the full ensemble breakdown." });
  }
  return flags;
}

export function percent(value: number | null | undefined, digits = 0): string {
  return typeof value === "number" && Number.isFinite(value) ? `${(value * 100).toFixed(digits)}%` : "—";
}
