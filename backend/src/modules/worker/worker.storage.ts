import fs from "node:fs/promises";
import path from "node:path";
import { randomUUID } from "node:crypto";

export interface PrivateWorkerStorage {
  save(fileName: string, contents: Buffer): Promise<void>;
  read(fileName: string): Promise<Buffer>;
  remove(fileName: string): Promise<void>;
}

const storageRoot = () => path.resolve(
  process.env.WORKER_STORAGE_DIR || path.join(process.cwd(), "storage", "worker-documents"),
);

const isSafeKey = (fileName: string) => /^[a-f0-9-]{36}\.[a-z0-9]{1,8}$/.test(fileName);

const resolveLocalPath = (fileName: string) => {
  if (!isSafeKey(fileName)) throw new Error("Invalid private storage key");
  const root = storageRoot();
  const resolved = path.resolve(root, fileName);
  if (path.dirname(resolved) !== root) throw new Error("Invalid private storage key");
  return resolved;
};

export const localWorkerStorage: PrivateWorkerStorage = {
  async save(fileName, contents) {
    const destination = resolveLocalPath(fileName);
    const root = storageRoot();
    await fs.mkdir(root, { recursive: true, mode: 0o700 });
    const temporary = path.join(root, `${randomUUID()}.tmp`);
    try {
      await fs.writeFile(temporary, contents, { flag: "wx", mode: 0o600 });
      await fs.rename(temporary, destination);
    } catch (error) {
      await fs.rm(temporary, { force: true }).catch(() => undefined);
      throw error;
    }
  },

  async read(fileName) {
    return fs.readFile(resolveLocalPath(fileName));
  },

  async remove(fileName) {
    await fs.rm(resolveLocalPath(fileName), { force: true });
  },
};

export const createStorageKey = (extension: string) => `${randomUUID()}.${extension}`;
