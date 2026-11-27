import { randomUUID } from "node:crypto";
import { promises as fs } from "node:fs";
import path from "node:path";

/**
 * Atomic, mutex-serialized JSON file store with per-path caching.
 * Prevents concurrent read-modify-write races and temp-file collisions.
 */
export class JsonFileStore<T> {
  private readonly getFilePath: () => string;
  private readonly createDefault: () => T;
  private readonly normalize?: (raw: unknown) => T;
  private cachedPath: string | null = null;
  private cachedData: T | null = null;
  private queue: Promise<void> = Promise.resolve();

  constructor(options: {
    getFilePath: () => string;
    createDefault: () => T;
    normalize?: (raw: unknown) => T;
  }) {
    this.getFilePath = options.getFilePath;
    this.createDefault = options.createDefault;
    this.normalize = options.normalize;
  }

  private withLock<R>(fn: () => Promise<R>): Promise<R> {
    const run = this.queue.then(fn, fn);
    this.queue = run.then(
      () => undefined,
      () => undefined
    );
    return run;
  }

  private async ensureFile(filePath: string): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    try {
      await fs.access(filePath);
    } catch {
      const initial = this.createDefault();
      await this.atomicWrite(filePath, initial);
    }
  }

  private async atomicWrite(filePath: string, data: T): Promise<void> {
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    const tempFile = `${filePath}.${randomUUID()}.tmp`;
    await fs.writeFile(tempFile, JSON.stringify(data, null, 2), "utf8");
    await fs.rename(tempFile, filePath);
    this.cachedPath = filePath;
    this.cachedData = data;
  }

  async read(): Promise<T> {
    const filePath = this.getFilePath();
    if (this.cachedData !== null && this.cachedPath === filePath) {
      return this.cachedData;
    }

    return this.withLock(async () => {
      const currentPath = this.getFilePath();
      if (this.cachedData !== null && this.cachedPath === currentPath) {
        return this.cachedData;
      }
      await this.ensureFile(currentPath);
      try {
        const raw = await fs.readFile(currentPath, "utf8");
        const parsed: unknown = JSON.parse(raw);
        const value = this.normalize ? this.normalize(parsed) : (parsed as T);
        this.cachedPath = currentPath;
        this.cachedData = value;
        return value;
      } catch {
        const fallback = this.createDefault();
        this.cachedPath = currentPath;
        this.cachedData = fallback;
        return fallback;
      }
    });
  }

  async update(updater: (current: T) => T | Promise<T>): Promise<T> {
    return this.withLock(async () => {
      const filePath = this.getFilePath();
      await this.ensureFile(filePath);
      let current: T;
      if (this.cachedData !== null && this.cachedPath === filePath) {
        current = this.cachedData;
      } else {
        try {
          const raw = await fs.readFile(filePath, "utf8");
          const parsed: unknown = JSON.parse(raw);
          current = this.normalize ? this.normalize(parsed) : (parsed as T);
        } catch {
          current = this.createDefault();
        }
      }
      const next = await updater(current);
      await this.atomicWrite(filePath, next);
      return next;
    });
  }

  invalidateCache(): void {
    this.cachedPath = null;
    this.cachedData = null;
  }
}
