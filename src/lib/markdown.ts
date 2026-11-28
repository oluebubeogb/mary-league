import { marked } from "marked";
import sanitizeHtml from "sanitize-html";

marked.setOptions({ gfm: true, breaks: true });

/**
 * Rich text. New content is saved as sanitized HTML from the editor; older content (and anything typed
 * without JavaScript) is Markdown or plain text. Both render the same way, so nothing needs migrating.
 */
const HTML_START = /^\s*<(p|h[1-6]|ul|ol|li|blockquote|div|pre|hr|table|br|strong|em|b|i|a|img|figure)[\s>/]/i;
export const isHtml = (s: string) => HTML_START.test(s);

const SANITIZE: sanitizeHtml.IOptions = {
  allowedTags: ["p", "br", "strong", "em", "b", "i", "u", "s", "a", "ul", "ol", "li", "h2", "h3", "h4", "blockquote", "hr", "img", "code", "pre", "table", "thead", "tbody", "tr", "th", "td"],
  allowedAttributes: { a: ["href", "title", "target", "rel"], img: ["src", "alt", "title", "loading"], ol: ["start"] },
  allowedSchemes: ["http", "https", "mailto", "tel"],
  allowedSchemesAppliedToAttributes: ["href", "src"],
  allowProtocolRelative: false,
  transformTags: {
    h1: "h2", // one page title only: editor headings start at h2
    a: (tagName, attribs) => ({ tagName, attribs: { ...attribs, rel: "noopener noreferrer", ...(attribs.href?.startsWith("http") ? { target: "_blank" } : {}) } }),
    img: (tagName, attribs) => ({ tagName, attribs: { ...attribs, loading: "lazy" } }),
  },
};

/** Markdown/plain text → HTML (HTML passes through). Not sanitized: call cleanRich/renderRich. */
export function toHtml(src: string | null | undefined): string {
  if (!src) return "";
  return isHtml(src) ? src : (marked.parse(src, { async: false }) as string);
}

/** Sanitize rich text before saving. Always stores HTML. */
export function cleanRich(src: string | null | undefined, max = 60_000): string {
  const html = sanitizeHtml(toHtml(src), SANITIZE).trim();
  // An editor left empty gives "<p></p>".
  return html.replace(/^(<p>\s*(<br\s*\/?>)?\s*<\/p>\s*)+$/i, "").slice(0, max);
}

/** Safe HTML for display (works for stored HTML and older Markdown). */
export function renderRich(src: string | null | undefined): string {
  if (!src) return "";
  return sanitizeHtml(toHtml(src), SANITIZE);
}
/** @deprecated kept for older call sites: renders Markdown or HTML. */
export const renderMarkdown = renderRich;

function decode(s: string) {
  return s.replace(/&nbsp;/g, " ").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;|&apos;/g, "'");
}

/** Plain-text preview of rich text or Markdown. */
export function excerpt(src: string | null | undefined, n = 180): string {
  if (!src) return "";
  let t = src;
  if (isHtml(t)) t = decode(t.replace(/<(br|\/p|\/li|\/h\d|\/blockquote)\s*\/?>/gi, " ").replace(/<[^>]+>/g, ""));
  else t = t.replace(/!\[[^\]]*\]\([^)]*\)/g, "").replace(/\[([^\]]*)\]\([^)]*\)/g, "$1").replace(/[#*_>`~]/g, "").replace(/^\s*[-+]\s+/gm, "").replace(/^\s*\d+[.)]\s+/gm, "");
  t = t.replace(/\s+/g, " ").trim();
  return t.length > n ? t.slice(0, n - 1).trimEnd() + "…" : t;
}

const CHAT_SANITIZE: sanitizeHtml.IOptions = {
  ...SANITIZE,
  allowedTags: ["p", "br", "strong", "em", "b", "i", "u", "s", "a", "ul", "ol", "li", "blockquote", "code", "pre"],
  allowedAttributes: { a: ["href", "title", "target", "rel"], ol: ["start"] },
};
/** Chat messages: a smaller set of tags (no headings, tables or inline images; files go in attachments). */
export function cleanChat(src: string | null | undefined, max = 8_000): string {
  const html = sanitizeHtml(toHtml(src), CHAT_SANITIZE).trim();
  return html.replace(/^(<p>\s*(<br\s*\/?>)?\s*<\/p>\s*)+$/i, "").replace(/(<p>\s*(<br\s*\/?>)?\s*<\/p>\s*)+$/i, "").slice(0, max);
}
/** First http(s) link in a chat message (for the link preview). */
export function firstLink(html: string): string | null {
  const m = /href="(https?:\/\/[^"]+)"/i.exec(html) ?? /(https?:\/\/[^\s<>"']+)/i.exec(html.replace(/<[^>]+>/g, " "));
  return m ? m[1].replace(/&amp;/g, "&").replace(/[).,;:!?]+$/, "") : null;
}
