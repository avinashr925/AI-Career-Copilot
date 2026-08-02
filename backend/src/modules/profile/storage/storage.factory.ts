import { StorageService } from "./storage.service";
import { LocalDiskStorageService } from "./local.storage";

// Single instance shared across the module. When an S3-backed implementation
// exists, this is the only line that changes:
//   export const storageService: StorageService = new S3StorageService();
export const storageService: StorageService = new LocalDiskStorageService();
