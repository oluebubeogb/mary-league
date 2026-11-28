/** A tiny one-page PDF (Helvetica text) for demo attachments and tests. */
export function simplePdf(title: string, lines: string[]): Buffer {
  const esc = (s: string) => s.replace(/[^\x20-\x7e]/g, (c) => (c === "·" ? "-" : c === "’" ? "'" : c === "₦" ? "N" : " ")).replace(/([\\()])/g, "\\$1");
  const ops: string[] = ["BT", "/F2 22 Tf", "1 0 0 1 56 770 Tm", `(${esc(title)}) Tj`, "ET", "0.18 0.38 0.69 RG 3 w 56 755 m 539 755 l S"];
  let y = 728;
  for (const l of lines) { ops.push("BT", "/F1 12 Tf", `1 0 0 1 56 ${y} Tm`, `(${esc(l)}) Tj`, "ET"); y -= l ? 20 : 12; }
  const content = ops.join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Resources << /Font << /F1 4 0 R /F2 5 0 R >> >> /Contents 6 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
  ];
  let out = "%PDF-1.4\n";
  const offs: number[] = [];
  objs.forEach((o, i) => { offs.push(Buffer.byteLength(out)); out += `${i + 1} 0 obj\n${o}\nendobj\n`; });
  const xref = Buffer.byteLength(out);
  out += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n${offs.map((o) => `${String(o).padStart(10, "0")} 00000 n \n`).join("")}`;
  out += `trailer\n<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return Buffer.from(out, "latin1");
}
