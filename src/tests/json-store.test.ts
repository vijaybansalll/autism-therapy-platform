import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { JsonFileStore } from "@/server/storage/json-store";

describe("JsonFileStore", () => {
  test("creates default file, reads, and applies serialized atomic updates", async () => {
    const tmpDir = mkdtempSync(path.join(os.tmpdir(), "atp-store-"));
    try {
      const filePath = path.join(tmpDir, "items.json");
      const store = new JsonFileStore<{ count: number; items: string[] }>({
        getFilePath: () => filePath,
        createDefault: () => ({ count: 0, items: [] }),
      });

      const initial = await store.read();
      expect(initial).toEqual({ count: 0, items: [] });

      // Run concurrent updates to verify mutex serialization
      await Promise.all(
        Array.from({ length: 10 }, (_, idx) =>
          store.update((curr) => ({
            count: curr.count + 1,
            items: [...curr.items, `item-${idx}`],
          }))
        )
      );

      store.invalidateCache();
      const persisted = await store.read();
      expect(persisted.count).toBe(10);
      expect(persisted.items).toHaveLength(10);
    } finally {
      rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
