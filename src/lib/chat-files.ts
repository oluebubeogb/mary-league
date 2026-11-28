/** Chat attachment checks: what we accept, sniffed from the bytes (not the browser's claimed type). */
export type FileKind = "image" | "pdf" | "docx" | "xlsx" | "csv";

export const MAX_FILE_MB = Number(process.env.CHAT_MAX_FILE_MB || 15);
export const MAX_FILES = 6;
export const ACCEPT = "image/jpeg,image/png,image/webp,image/gif,application/pdf,.pdf,.docx,.xlsx,.csv,text/csv";

export const MIME: Record<FileKind, string> = {
  image: "image/webp",
  pdf: "application/pdf",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  xlsx: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  csv: "text/csv; charset=utf-8",
};

const ext = (name: string) => (/\.([a-z0-9]{1,6})$/i.exec(name)?.[1] ?? "").toLowerCase();

function isImage(b: Buffer) {
  if (b.length < 12) return false;
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return true; // JPEG
  if (b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return true; // PNG
  if (b.subarray(0, 4).toString("latin1") === "GIF8") return true;
  if (b.subarray(0, 4).toString("latin1") === "RIFF" && b.subarray(8, 12).toString("latin1") === "WEBP") return true;
  return false;
}

/** Returns the kind, or an error message explaining why the file was refused. */
export function detectKind(name: string, b: Buffer): { kind: FileKind } | { error: string } {
  if (!b.length) return { error: `${name} is empty.` };
  if (b.length > MAX_FILE_MB * 1024 * 1024) return { error: `${name} is larger than ${MAX_FILE_MB} MB.` };
  const e = ext(name);
  if (isImage(b)) return { kind: "image" };
  if (b.subarray(0, 5).toString("latin1") === "%PDF-") return { kind: "pdf" };
  const zip = b[0] === 0x50 && b[1] === 0x4b && b[2] === 0x03 && b[3] === 0x04;
  if (zip && e === "docx" && b.includes("word/")) return { kind: "docx" };
  if (zip && e === "xlsx" && b.includes("xl/")) return { kind: "xlsx" };
  if (e === "csv") {
    const head = b.subarray(0, 65536);
    if (head.includes(0)) return { error: `${name} doesn’t look like a CSV file.` };
    try { new TextDecoder("utf-8", { fatal: true }).decode(head.subarray(0, Math.max(0, head.length - 4))); } catch { return { error: `${name} isn’t UTF-8 text.` }; }
    return { kind: "csv" };
  }
  if (["docx", "xlsx", "pdf", "jpg", "jpeg", "png", "webp", "gif"].includes(e)) return { error: `${name} looks damaged or isn’t really a .${e} file.` };
  return { error: `${name}: only photos, PDF, Word (.docx), Excel (.xlsx) and CSV files can be shared.` };
}

/** File names are shown and used in downloads: keep them short and harmless. */
export function safeName(name: string) {
  const n = name.normalize("NFC").replace(/[\u0000-\u001f\u007f"\\/<>:|?*]+/g, " ").replace(/\s+/g, " ").trim().slice(-120);
  return n || "file";
}

export function prettySize(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 * 1024) return `${Math.round(n / 1024)} KB`;
  return `${(n / 1024 / 1024).toFixed(n < 10 * 1024 * 1024 ? 1 : 0)} MB`;
}
