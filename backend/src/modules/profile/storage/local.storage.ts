import fs from "fs";
import fsp from "fs/promises";
import path from "path";
import { v4 as uuid } from "uuid";
import { env } from "@config/env";
import { NotFoundError } from "@utils/AppError";
import { StorageService, StoredFileMeta, SaveFileInput } from "./storage.service";

const ROOT = path.resolve(process.cwd(), env.UPLOAD_DIR);

/** Strips path separators and control chars so a crafted filename can't escape ROOT. */
function sanitizeFileName(name: string): string {
  return path
    .basename(name)
    .replace(/[^a-zA-Z0-9._-]/g, "_")
    .slice(-150);
}

/** Resolves a storage key to an absolute path and guarantees it stays inside ROOT. */
function resolveWithinRoot(key: string): string {
  const resolved = path.resolve(ROOT, key);
  if (!resolved.startsWith(ROOT + path.sep) && resolved !== ROOT) {
    throw new NotFoundError("Invalid file reference");
  }
  return resolved;
}

export class LocalDiskStorageService implements StorageService {
  async save(input: SaveFileInput): Promise<StoredFileMeta> {
    const safeName = sanitizeFileName(input.originalName);
    const key = path.posix.join("resumes", input.ownerId, `${uuid()}-${safeName}`);
    const absolutePath = resolveWithinRoot(key);

    await fsp.mkdir(path.dirname(absolutePath), { recursive: true });
    await fsp.writeFile(absolutePath, input.buffer, { mode: 0o600 });

    return {
      key,
      originalName: input.originalName,
      mimeType: input.mimeType,
      size: input.buffer.length,
    };
  }

  readStream(key: string) {
    const absolutePath = resolveWithinRoot(key);
    if (!fs.existsSync(absolutePath)) {
      throw new NotFoundError("File not found");
    }
    return fs.createReadStream(absolutePath);
  }

  async delete(key: string): Promise<void> {
    const absolutePath = resolveWithinRoot(key);
    await fsp.rm(absolutePath, { force: true });
  }

  async exists(key: string): Promise<boolean> {
    const absolutePath = resolveWithinRoot(key);
    try {
      await fsp.access(absolutePath, fs.constants.F_OK);
      return true;
    } catch {
      return false;
    }
  }
}
