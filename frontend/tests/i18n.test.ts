import { describe, expect, it } from "vitest";
import { dictionaries } from "../apps/web/src/i18n";

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe("English/Bangla dictionary", () => {
  const en = dictionaries.en as Record<string, string>;
  const bn = dictionaries.bn as Record<string, string>;
  it("translates every English key (no English leaks into the Bangla UI)", () => {
    const missing = Object.keys(en).filter(k => !(k in bn));
    expect(missing).toEqual([]);
  });
  it("has no unknown or empty Bangla keys", () => {
    expect(Object.keys(bn).filter(k => !(k in en))).toEqual([]);
    expect(Object.entries(bn).filter(([, v]) => !v.trim()).map(([k]) => k)).toEqual([]);
  });
  it("keeps the same {placeholders}", () => {
    const bad = Object.keys(bn).filter(k => placeholders(en[k]).join() !== placeholders(bn[k]).join());
    expect(bad).toEqual([]);
  });
});
