import { describe, expect, it } from "vitest";
import { argmaxClass, csvCell, probabilityRows, reviewFlags, toCsv, type ScanResult } from "@eggplant/shared";

const base: ScanResult = {
  id: "x", classId: "fungal", disease: "Fungal leaf disease", confidence: 0.8,
  topPredictions: [], probabilities: { healthy: 0.1, fungal: 0.8, mosaic_virus: 0.1 },
  members: [
    { name: "mobilenet_v3_small", probabilities: { healthy: 0.1, fungal: 0.8, mosaic_virus: 0.1 } },
    { name: "efficientnet_b0", probabilities: { healthy: 0.1, fungal: 0.7, mosaic_virus: 0.2 } }
  ],
  contractVersion: "bi-ede-inference/2", createdAt: "2026-11-30T00:00:00Z", status: "completed"
};

describe("review flags", () => {
  it("no flags for a confident, unanimous result", () => expect(reviewFlags(base)).toEqual([]));
  it("flags low probability and disagreement", () => {
    const ids = reviewFlags({ ...base, confidence: 0.45, members: [base.members![0], { name: "convnext_tiny", probabilities: { healthy: 0.6, fungal: 0.2, mosaic_virus: 0.2 } }] }).map(f => f.id);
    expect(ids).toEqual(["low_probability", "disagreement"]);
  });
  it("always flags a dummy model", () => expect(reviewFlags({ ...base, model: { bundleId: "d", dummy: true } })[0].id).toBe("test_model"));
  it("flags legacy records", () => expect(reviewFlags({ ...base, probabilities: null, contractVersion: "legacy/1" }).map(f => f.id)).toContain("legacy"));
  it("argmax ties follow canonical order", () => expect(argmaxClass({ healthy: 0.4, fungal: 0.4, mosaic_virus: 0.2 })).toBe("healthy"));
  it("probability rows come in canonical order", () => expect(probabilityRows(base).map(r => r.classId)).toEqual(["healthy", "fungal", "mosaic_virus"]));
});

describe("CSV", () => {
  it("escapes quotes and neutralizes formulas", () => {
    expect(csvCell('a"b')).toBe('"a""b"');
    expect(csvCell("=HYPERLINK(1)")).toBe(`"'=HYPERLINK(1)"`);
    expect(csvCell(-1)).toBe(`"'-1"`);
  });
  it("uses real line breaks", () => expect(toCsv([["a"], ["b"]])).toBe('"a"\r\n"b"'));
});
