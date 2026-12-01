import assert from "node:assert/strict";
import { describe, it, test } from "node:test";

export { describe, it, test };

export interface Matchers {
  toBe(expected: unknown): void;
  toEqual(expected: unknown): void;
  toContain(expected: unknown): void;
  toHaveLength(length: number): void;
  toBeGreaterThan(value: number): void;
  toBeGreaterThanOrEqual(value: number): void;
  toBeLessThanOrEqual(value: number): void;
}

function normalizeUndefined(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(normalizeUndefined);
  }
  if (value !== null && typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value)) {
      if (v !== undefined) {
        out[k] = normalizeUndefined(v);
      }
    }
    return out;
  }
  return value;
}

export function expect(actual: unknown): Matchers {
  return {
    toBe(expected: unknown) {
      assert.strictEqual(actual, expected);
    },
    toEqual(expected: unknown) {
      assert.deepStrictEqual(
        normalizeUndefined(actual),
        normalizeUndefined(expected)
      );
    },
    toContain(expected: unknown) {
      if (typeof actual === "string") {
        assert.ok(
          actual.includes(String(expected)),
          `Expected "${actual}" to contain "${String(expected)}"`
        );
        return;
      }
      if (Array.isArray(actual)) {
        assert.ok(
          actual.includes(expected),
          `Expected array to contain ${String(expected)}`
        );
        return;
      }
      assert.fail("toContain expects a string or array");
    },
    toHaveLength(length: number) {
      const actualLen = (actual as { length?: number })?.length;
      assert.strictEqual(actualLen, length);
    },
    toBeGreaterThan(value: number) {
      assert.ok(Number(actual) > value, `Expected ${actual} > ${value}`);
    },
    toBeGreaterThanOrEqual(value: number) {
      assert.ok(Number(actual) >= value, `Expected ${actual} >= ${value}`);
    },
    toBeLessThanOrEqual(value: number) {
      assert.ok(Number(actual) <= value, `Expected ${actual} <= ${value}`);
    },
  };
}
