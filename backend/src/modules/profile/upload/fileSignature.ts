/**
 * Validates file *content*, not just the client-supplied mimetype (which is
 * trivially spoofable). PDF and DOCX both have well-defined magic bytes at
 * the start of the file:
 *   - PDF:  starts with "%PDF-"
 *   - DOCX: is a ZIP archive, starts with the local-file-header signature
 *           0x50 0x4B 0x03 0x04 ("PK\x03\x04")
 *
 * This is a real check against the actual bytes on disk/in memory — not a
 * stub. It does not replace a dedicated AV scanner (see README extension
 * notes), but it does catch the common case of a renamed .exe or script
 * being uploaded with a spoofed Content-Type.
 */
export type AllowedResumeType = "application/pdf" | "application/vnd.openxmlformats-officedocument.wordprocessingml.document";

const PDF_SIGNATURE = Buffer.from("%PDF-", "ascii");
const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export function matchesDeclaredType(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === "application/pdf") {
    return buffer.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE);
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    return buffer.subarray(0, ZIP_SIGNATURE.length).equals(ZIP_SIGNATURE);
  }
  return false;
}

export const ALLOWED_RESUME_MIME_TYPES: AllowedResumeType[] = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];
