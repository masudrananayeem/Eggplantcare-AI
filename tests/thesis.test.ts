import { describe, expect, it } from "vitest";
import { CLASS_ORDER, CLASSES, DEPLOYMENT_INPUT_SPEC, MODEL_CARD, OUT_OF_SCOPE, THESIS_RESULTS, thesisText } from "@eggplant/shared";

describe("thesis taxonomy", () => {
  it("matches the protocol order Healthy 0, Fungal 1, Mosaic Virus 2", () => {
    expect(CLASS_ORDER).toEqual(["healthy", "fungal", "mosaic_virus"]);
    CLASS_ORDER.forEach((id, i) => expect(CLASSES[id].index).toBe(i));
  });
  it("never lists an excluded class as a model class", () => {
    const labels = CLASS_ORDER.map(id => CLASSES[id].label.toLowerCase()).join(" ");
    for (const excluded of ["white mold", "wilt", "insect", "blight"]) expect(labels).not.toContain(excluded);
  });
  it("has Bangla content with the same structure as English", () => {
    const bn = thesisText("bn");
    for (const id of CLASS_ORDER) {
      expect(bn.classes[id].index).toBe(CLASSES[id].index);
      expect(bn.classes[id].tone).toBe(CLASSES[id].tone);
      expect(bn.classes[id].visibleSigns).toHaveLength(CLASSES[id].visibleSigns.length);
      expect(bn.classes[id].generalCare).toHaveLength(CLASSES[id].generalCare.length);
      expect(bn.classes[id].label).not.toBe(CLASSES[id].label);
    }
    expect(bn.outOfScope).toHaveLength(OUT_OF_SCOPE.length);
    expect(bn.tips).toHaveLength(DEPLOYMENT_INPUT_SPEC.tips.length);
    expect(bn.modelCard.method).toHaveLength(MODEL_CARD.method.length);
    expect(bn.results.rows.map(r => r.id)).toEqual(THESIS_RESULTS.rows.map(r => r.id));
    expect(bn.results.rows.every(r => r.method.length > 0)).toBe(true);
  });
});

describe("thesis results", () => {
  const f1 = Object.fromEntries(THESIS_RESULTS.rows.map(r => [r.id, r.macroF1]));
  it("hypothesis deltas agree with the macro-F1 table (percentage points)", () => {
    const pairs: Record<string, [string, string]> = { H1: ["t3_uniform", "t1_uniform"], H2: ["t2_uniform", "t1_uniform"], H3: ["t3_uniform", "t2_uniform"] };
    for (const h of THESIS_RESULTS.hypotheses) {
      const [a, b] = pairs[h.id];
      expect(Math.abs(f1[a] - f1[b] - h.delta)).toBeLessThan(0.02);
      expect(h.ci[0]).toBeLessThan(h.delta);
      expect(h.ci[1]).toBeGreaterThan(h.delta);
      expect(h.supported).toBe(h.ci[0] > 0);
    }
  });
  it("keeps every metric a percentage", () => {
    for (const r of THESIS_RESULTS.rows) for (const v of [r.accuracy, r.macroF1, r.auc]) expect(v).toBeGreaterThan(0), expect(v).toBeLessThanOrEqual(100);
  });
  it("does not describe field labels as pathologist- or laboratory-confirmed", () => {
    const text = JSON.stringify([MODEL_CARD, CLASSES, thesisText("bn")]).toLowerCase();
    expect(text).not.toContain("pathologist-labelled");
    expect(text).not.toContain("pathologist confirms");
    expect(text).not.toContain("রোগতত্ত্ববিদ দ্বারা লেবেল");
  });
});
