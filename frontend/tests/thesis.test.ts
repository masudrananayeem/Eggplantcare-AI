import { describe, expect, it } from "vitest";
import { CLASS_ORDER, CLASSES, DEPLOYMENT_INPUT_SPEC, OUT_OF_SCOPE, thesisText } from "@eggplant/shared";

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
    expect(bn.modelCard.evaluation).toBeNull(); // no results before Stage 5
  });
});
