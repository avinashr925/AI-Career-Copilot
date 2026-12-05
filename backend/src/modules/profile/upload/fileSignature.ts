/**
 * Validates file content bytes, not just client-supplied Content-Type:
 *   - PDF:  starts with "%PDF-"
 *   - DOCX: ZIP local-file-header ("PK\x03\x04") AND OOXML markers ("[Content_Types].xml" or "word/")
 *   - TXT:  printable UTF-8 text without NUL bytes
 */
export type AllowedResumeType =
  | "application/pdf"
  | "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  | "text/plain";

const PDF_SIGNATURE = Buffer.from("%PDF-", "ascii");
const ZIP_SIGNATURE = Buffer.from([0x50, 0x4b, 0x03, 0x04]);

export function matchesDeclaredType(buffer: Buffer, mimeType: string): boolean {
  if (mimeType === "application/pdf") {
    return buffer.subarray(0, PDF_SIGNATURE.length).equals(PDF_SIGNATURE);
  }
  if (mimeType === "application/vnd.openxmlformats-officedocument.wordprocessingml.document") {
    if (!buffer.subarray(0, ZIP_SIGNATURE.length).equals(ZIP_SIGNATURE)) {
      return false;
    }
    // Reject generic ZIP/JAR archives renamed to .docx by verifying OOXML entries
    return buffer.includes("[Content_Types].xml") || buffer.includes("word/");
  }
  if (mimeType === "text/plain") {
    if (buffer.length === 0 || buffer.includes(0x00)) {
      return false;
    }
    const decoded = buffer.toString("utf-8");
    return decoded.trim().length > 0 && !decoded.includes("\ufffd");
  }
  return false;
}

export function safeContentDisposition(originalName: string): string {
  const cleaned = originalName
    .replace(/[\r\n"/\\]/g, "_")
    .replace(/[^\x20-\x7E]/g, "_")
    .slice(0, 150) || "resume";
  const encoded = encodeURIComponent(originalName.replace(/[\r\n]/g, "")).slice(0, 200);
  return `attachment; filename="${cleaned}"; filename*=UTF-8''${encoded}`;
}

export const ALLOWED_RESUME_MIME_TYPES: AllowedResumeType[] = [
  "application/pdf",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "text/plain",
];
