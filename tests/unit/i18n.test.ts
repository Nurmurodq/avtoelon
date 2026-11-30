import { describe, expect, it } from "vitest";

import en from "../../messages/en.json";
import ru from "../../messages/ru.json";
import uz from "../../messages/uz.json";

function flatten(obj: Record<string, unknown>, prefix = ""): Record<string, string> {
  return Object.entries(obj).reduce<Record<string, string>>((acc, [k, v]) => {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === "object") Object.assign(acc, flatten(v as Record<string, unknown>, key));
    else acc[key] = String(v);
    return acc;
  }, {});
}

const placeholders = (s: string) => [...s.matchAll(/\{(\w+)(?:,|\})/g)].map((m) => m[1]).sort();

describe("translations", () => {
  const base = flatten(uz);
  for (const [locale, messages] of Object.entries({ ru, en })) {
    const flat = flatten(messages);
    it(`${locale} has exactly the same keys as uz`, () => {
      expect(Object.keys(flat).sort()).toEqual(Object.keys(base).sort());
    });
    it(`${locale} keeps the same ICU placeholders`, () => {
      for (const [key, value] of Object.entries(base)) {
        expect(placeholders(flat[key]!), key).toEqual(placeholders(value));
      }
    });
  }

  it("has no empty strings", () => {
    for (const messages of [uz, ru, en]) {
      for (const [key, value] of Object.entries(flatten(messages))) expect(value.trim(), key).not.toBe("");
    }
  });
});
