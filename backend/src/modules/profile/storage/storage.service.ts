import { Readable } from "stream";

export interface StoredFileMeta {
  key: string;
  originalName: string;
  mimeType: string;
  size: number;
}

export interface SaveFileInput {
  buffer: Buffer;
  originalName: string;
  mimeType: string;
  ownerId: string;
}

/**
 * Storage contract for anything that persists user-uploaded binary files.
 *
 * `LocalDiskStorageService` is the implementation used in dev/self-hosted
 * deployments. Swapping to S3/GCS later means writing an
 * `S3StorageService implements StorageService` and changing one line in
 * `storage.factory.ts` — no caller in profile.service.ts or elsewhere needs
 * to change.
 */
export interface StorageService {
  save(input: SaveFileInput): Promise<StoredFileMeta>;
  readStream(key: string): Readable;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}
