// Tiny local SMTP catcher for tests: SMTP on :1025, JSON API on :1080.
//   GET /messages -> [{ id, to, from, subject, html, text, headers, date }]   DELETE /messages -> clear
// Usage: node scripts/smtp-catcher.mjs   (then run the app/worker with SMTP_HOST=localhost SMTP_PORT=1025)
import { SMTPServer } from "smtp-server";
import { simpleParser } from "mailparser";
import http from "node:http";

const SMTP_PORT = Number(process.env.CATCHER_SMTP_PORT ?? 1025);
const HTTP_PORT = Number(process.env.CATCHER_HTTP_PORT ?? 1080);
let messages = []; let n = 0;

const smtp = new SMTPServer({
  authOptional: true, disabledCommands: ["STARTTLS"], logger: false, disableReverseLookup: true, name: "localhost",
  onData(stream, session, cb) {
    simpleParser(stream).then((m) => {
      const headers = {};
      // Raw header values (mailparser would turn List-* headers into objects).
      for (const h of m.headerLines) headers[h.key] = h.line.slice(h.line.indexOf(":") + 1).replace(/\r?\n\s+/g, " ").trim();
      messages.push({ id: ++n, to: session.envelope.rcptTo.map((r) => r.address), from: session.envelope.mailFrom?.address, subject: m.subject, html: m.html || "", text: m.text || "", headers, date: new Date().toISOString() });
      cb();
    }).catch(cb);
  },
});
smtp.listen(SMTP_PORT, () => console.log(`[catcher] SMTP on ${SMTP_PORT}`));

http.createServer((req, res) => {
  if (req.method === "DELETE") { messages = []; res.end("ok"); return; }
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(messages));
}).listen(HTTP_PORT, () => console.log(`[catcher] HTTP on ${HTTP_PORT}`));
