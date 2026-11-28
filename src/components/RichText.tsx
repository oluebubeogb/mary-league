"use client";
import { useEffect, useId, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { marked } from "marked";
import {
  Undo2, Redo2, Bold, Italic, Strikethrough, Heading2, Heading3, List, ListOrdered, Quote, Link2, Unlink, RemoveFormatting, PenLine, Check, X,
} from "lucide-react";

const HTML_START = /^\s*<(p|h[1-6]|ul|ol|li|blockquote|div|pre|hr|table|br|strong|em|b|i|a|img|figure)[\s>/]/i;
const md = (s: string) => marked.parse(s, { async: false, gfm: true, breaks: true }) as string;

/** Does pasted plain text look like Markdown (bold, italics, lists, headings, links, quotes)? */
export function looksLikeMarkdown(t: string): boolean {
  return /(^|\n)\s{0,3}(#{1,6}\s|[-*+]\s+\S|\d+[.)]\s+\S|>\s)/.test(t) || /\*\*[^*\n]+\*\*|__[^_\n]+__|(^|[\s(])\*[^*\s][^*\n]*\*(?=[\s).,!?:;]|$)|(^|[\s(])_[^_\s][^_\n]*_(?=[\s).,!?:;]|$)|\[[^\]\n]+\]\([^)\s]+\)|~~[^~\n]+~~/.test(t);
}
/** HTML from the clipboard that carries real formatting (not just a code editor's coloured spans). */
const richHtml = (h: string) => /<(strong|b|em|i|u|s|ul|ol|li|h[1-6]|blockquote|a\s)[\s>]/i.test(h);

function Btn({ on, label, onClick, children, disabled }: { on?: boolean; label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className={`rte-btn ${on ? "is-on" : ""}`} aria-label={label} title={label} aria-pressed={on} onMouseDown={(e) => e.preventDefault()} onClick={onClick} disabled={disabled}>
      {children}
    </button>
  );
}

function Toolbar({ editor, onLink }: { editor: Editor; onLink: () => void }) {
  const s = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      undo: e.can().undo(), redo: e.can().redo(),
      bold: e.isActive("bold"), italic: e.isActive("italic"), strike: e.isActive("strike"),
      h2: e.isActive("heading", { level: 2 }), h3: e.isActive("heading", { level: 3 }),
      ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), quote: e.isActive("blockquote"), link: e.isActive("link"),
    }),
  });
  const c = () => editor.chain().focus();
  return (
    <div className="rte-toolbar" role="toolbar" aria-label="Formatting">
      <Btn label="Undo (Ctrl+Z)" onClick={() => c().undo().run()} disabled={!s.undo}><Undo2 /></Btn>
      <Btn label="Redo (Ctrl+Shift+Z)" onClick={() => c().redo().run()} disabled={!s.redo}><Redo2 /></Btn>
      <span className="rte-sep" aria-hidden="true" />
      <Btn label="Bold (Ctrl+B)" on={s.bold} onClick={() => c().toggleBold().run()}><Bold /></Btn>
      <Btn label="Italic (Ctrl+I)" on={s.italic} onClick={() => c().toggleItalic().run()}><Italic /></Btn>
      <Btn label="Strikethrough" on={s.strike} onClick={() => c().toggleStrike().run()}><Strikethrough /></Btn>
      <span className="rte-sep" aria-hidden="true" />
      <Btn label="Heading" on={s.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}><Heading2 /></Btn>
      <Btn label="Small heading" on={s.h3} onClick={() => c().toggleHeading({ level: 3 }).run()}><Heading3 /></Btn>
      <span className="rte-sep" aria-hidden="true" />
      <Btn label="Bulleted list" on={s.ul} onClick={() => c().toggleBulletList().run()}><List /></Btn>
      <Btn label="Numbered list" on={s.ol} onClick={() => c().toggleOrderedList().run()}><ListOrdered /></Btn>
      <Btn label="Quote" on={s.quote} onClick={() => c().toggleBlockquote().run()}><Quote /></Btn>
      <span className="rte-sep" aria-hidden="true" />
      <Btn label="Add a link" on={s.link} onClick={onLink}><Link2 /></Btn>
      {s.link && <Btn label="Remove link" onClick={() => c().extendMarkRange("link").unsetLink().run()}><Unlink /></Btn>}
      <Btn label="Clear formatting" onClick={() => c().unsetAllMarks().clearNodes().run()}><RemoveFormatting /></Btn>
    </div>
  );
}

/**
 * Rich text editor (TipTap) used for every long text on the site: posts, events, pages, interests.
 * Toolbar with undo/redo; pasting Markdown (**bold**, *italic*, lists, # headings, [links](…)) turns into formatting.
 * The form receives sanitised-on-save HTML through a hidden input named `name`.
 */
export function RichTextField({ name, defaultValue = "", label = "Text", placeholder = "Write here… (you can paste from WhatsApp, Word or Markdown)", minRows = 8 }: {
  name: string; defaultValue?: string; label?: string; placeholder?: string; minRows?: number;
}) {
  const id = useId();
  const [initial] = useState(() => (defaultValue ? (HTML_START.test(defaultValue) ? defaultValue : md(defaultValue)) : ""));
  const [html, setHtml] = useState(initial);
  const [linkOpen, setLinkOpen] = useState(false);
  const [href, setHref] = useState("");
  const linkInput = useRef<HTMLInputElement>(null);
  const editorRef = useRef<Editor | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2, 3] }, link: { openOnClick: false, autolink: true, defaultProtocol: "https", HTMLAttributes: { rel: "noopener noreferrer" } } }),
      Placeholder.configure({ placeholder }),
    ],
    content: initial,
    editorProps: {
      attributes: { class: "prose-mlg rte-content", "aria-labelledby": `${id}-l`, role: "textbox", "aria-multiline": "true", style: `min-height:${minRows * 1.6}em` },
      handlePaste: (_view, event) => {
        const text = event.clipboardData?.getData("text/plain") ?? "";
        const htmlData = event.clipboardData?.getData("text/html") ?? "";
        if (!text || (htmlData && richHtml(htmlData)) || !looksLikeMarkdown(text)) return false;
        editorRef.current?.chain().focus().insertContent(md(text)).run();
        return true;
      },
    },
    onUpdate: ({ editor: e }) => setHtml(e.isEmpty ? "" : e.getHTML()),
  });
  useEffect(() => { editorRef.current = editor; }, [editor]);

  function openLink() {
    if (!editor) return;
    setHref(editor.getAttributes("link").href ?? "");
    setLinkOpen(true);
    setTimeout(() => linkInput.current?.focus(), 30);
  }
  function applyLink() {
    if (!editor) return;
    const url = href.trim();
    if (!url) editor.chain().focus().extendMarkRange("link").unsetLink().run();
    else {
      const full = /^(https?:|mailto:|tel:)/i.test(url) ? url : `https://${url}`;
      if (editor.state.selection.empty && !editor.isActive("link")) editor.chain().focus().insertContent(`<a href="${full.replace(/"/g, "&quot;")}">${url.replace(/</g, "&lt;")}</a> `).run();
      else editor.chain().focus().extendMarkRange("link").setLink({ href: full }).run();
    }
    setLinkOpen(false);
  }

  return (
    <div className="rte" data-testid={`rte-${name}`}>
      <span id={`${id}-l`} className="label icon-label"><span className="icon-chip" aria-hidden="true"><PenLine /></span>{label}</span>
      <div className="rte-frame">
        {editor ? <Toolbar editor={editor} onLink={openLink} /> : <div className="rte-toolbar" aria-hidden="true"><span className="skeleton h-8 w-64 rounded-lg" /></div>}
        {linkOpen && (
          <div className="rte-link fade-in">
            <Link2 className="h-4 w-4 text-marian" aria-hidden="true" />
            <input ref={linkInput} value={href} onChange={(e) => setHref(e.target.value)} placeholder="Paste a link, e.g. https://…" className="min-w-0 flex-1 bg-transparent text-[15px] outline-none"
              onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); applyLink(); } if (e.key === "Escape") { e.preventDefault(); setLinkOpen(false); editor?.commands.focus(); } }} aria-label="Link address" />
            <button type="button" className="rte-btn" onClick={applyLink} aria-label="Apply link"><Check /></button>
            <button type="button" className="rte-btn" onClick={() => setLinkOpen(false)} aria-label="Cancel"><X /></button>
          </div>
        )}
        {editor ? <EditorContent editor={editor} /> : <div className="prose-mlg rte-content" style={{ minHeight: `${minRows * 1.6}em` }} dangerouslySetInnerHTML={{ __html: initial }} />}
      </div>
      <input type="hidden" name={name} value={html} />
      <p className="mt-1 text-xs muted">Tip: paste text with **bold**, *italics*, lists or # headings and it is formatted for you.</p>
    </div>
  );
}
