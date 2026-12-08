import { expect, it } from "vitest";
import en from "../../translations/en.preview.json";
import es from "../../translations/es.preview.json";
import pt from "../../translations/pt-BR.preview.json";

function inspect(node: Record<string, unknown>, prefix = ""): Record<string, string[]> {
  const keys = Object.keys(node);
  expect(keys, prefix).toEqual([...keys].sort());
  return Object.fromEntries(keys.flatMap((key): [string, string[]][] => {
    const path = prefix ? `${prefix}.${key}` : key;
    const entry = node[key];
    if (typeof entry === "string") {
      expect(entry.trim(), path).not.toBe("");
      const slots = [...entry.matchAll(/\{\{\s*(\w+)\s*\}\}/g)].map((match) => match[1]);
      return [[path, [...new Set(slots)].sort()]];
    }
    if (typeof entry !== "object" || entry === null || Array.isArray(entry)) throw new Error(`Invalid catalog field: ${path}`);
    return Object.entries(inspect(entry as Record<string, unknown>, path));
  }));
}

it("keeps every locale alphabetized with the same keys and interpolation placeholders", () => {
  const expected = inspect(en);
  expect(inspect(pt)).toEqual(expected);
  expect(inspect(es)).toEqual(expected);
});
