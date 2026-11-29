"use client";
import { useEffect, useRef, useState } from "react";
import { EditorContent, useEditor, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import Placeholder from "@tiptap/extension-placeholder";
import { Bold, Italic, Strikethrough, List, ListOrdered, Quote, Code, Link2, Paperclip, SendHorizontal, Megaphone, Type, X, CornerUpLeft, FileText, FileSpreadsheet, Table2, Image as ImageIcon, Pencil, Check } from "lucide-react";
import { ACCEPT, MAX_FILES, prettySize } from "@/lib/chat-files";

export type ReplyTarget = { id: string; authorName: string; text: string };
export type EditTarget = { id: string; html: string };
type Pending = { id: string; file: File; url: string | null };

const OK_EXT = /\.(jpe?g|png|webp|gif|pdf|docx|xlsx|csv)$/i;
export function fileIcon(name: string) {
  if (/\.pdf$/i.test(name)) return FileText;
  if (/\.xlsx$/i.test(name)) return FileSpreadsheet;
  if (/\.csv$/i.test(name)) return Table2;
  if (/\.(jpe?g|png|webp|gif)$/i.test(name)) return ImageIcon;
  return FileText;
}

function Tools({ editor }: { editor: Editor }) {
  const s = useEditorState({ editor, selector: ({ editor: e }) => ({ b: e.isActive("bold"), i: e.isActive("italic"), s: e.isActive("strike"), ul: e.isActive("bulletList"), ol: e.isActive("orderedList"), q: e.isActive("blockquote"), c: e.isActive("code"), a: e.isActive("link") }) });
  const btn = (on: boolean, label: string, Icon: typeof Bold, run: () => void) => (
    <button type="button" className={`chat-tool ${on ? "on" : ""}`} aria-pressed={on} aria-label={label} title={label} onMouseDown={(e) => e.preventDefault()} onClick={run}><Icon /></button>
  );
  return (
    <div className="chat-tools fade-in" role="toolbar" aria-label="Formatting">
      {btn(s.b, "Bold", Bold, () => editor.chain().focus().toggleBold().run())}
      {btn(s.i, "Italic", Italic, () => editor.chain().focus().toggleItalic().run())}
      {btn(s.s, "Strikethrough", Strikethrough, () => editor.chain().focus().toggleStrike().run())}
      {btn(s.ul, "Bulleted list", List, () => editor.chain().focus().toggleBulletList().run())}
      {btn(s.ol, "Numbered list", ListOrdered, () => editor.chain().focus().toggleOrderedList().run())}
      {btn(s.q, "Quote", Quote, () => editor.chain().focus().toggleBlockquote().run())}
      {btn(s.c, "Code", Code, () => editor.chain().focus().toggleCode().run())}
      {btn(s.a, "Link", Link2, () => {
        if (editor.isActive("link")) { editor.chain().focus().unsetLink().run(); return; }
        const url = window.prompt("Link address", "https://");
        if (url && /^https?:\/\/\S+$/i.test(url.trim())) {
          if (editor.state.selection.empty) editor.chain().focus().insertContent(`<a href="${url.trim().replace(/"/g, "&quot;")}">${url.trim().replace(/</g, "&lt;")}</a> `).run();
          else editor.chain().focus().setLink({ href: url.trim() }).run();
        }
      })}
    </div>
  );
}

export function ChatComposer({ groupName, isAdmin, reply, onCancelReply, onSend, disabledReason, dropFiles, maxFileMb, editing, onCancelEdit, onSaveEdit }: {
  groupName: string; isAdmin: boolean; reply: ReplyTarget | null; onCancelReply: () => void;
  onSend: (o: { html: string; files: File[]; announcement: boolean }) => Promise<boolean>;
  disabledReason?: string | null; dropFiles?: File[] | null;
  /** Per-file limit from the server (CHAT_MAX_FILE_MB), so the browser checks the same number. */
  maxFileMb: number;
  /** Editing one of her own messages: the editor holds its text and Send saves the change. */
  editing?: EditTarget | null; onCancelEdit?: () => void; onSaveEdit?: (html: string) => Promise<boolean>;
}) {
  const [files, setFiles] = useState<Pending[]>([]);
  const [announce, setAnnounce] = useState(false);
  const [tools, setTools] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [empty, setEmpty] = useState(true);
  const input = useRef<HTMLInputElement>(null);
  const sendRef = useRef<() => void>(() => {});
  const cancelEditRef = useRef<(() => void) | null>(null);

  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: false, horizontalRule: false, codeBlock: false, link: { openOnClick: false, autolink: true, defaultProtocol: "https", HTMLAttributes: { rel: "noopener noreferrer" } } }),
      Placeholder.configure({ placeholder: () => (announce ? "Write an announcement…" : `Message ${groupName}`) }),
    ],
    editorProps: {
      attributes: { class: "chat-input", role: "textbox", "aria-multiline": "true", "aria-label": "Message", "data-testid": "chat-input" },
      handleKeyDown: (_v, e) => {
        if (e.key === "Escape" && cancelEditRef.current) { cancelEditRef.current(); return true; }
        const coarse = typeof window !== "undefined" && window.matchMedia("(pointer: coarse)").matches;
        if (e.key === "Enter" && !e.shiftKey && !coarse && !e.isComposing) {
          // Inside a list, Enter makes a new item.
          if (editorRef.current?.isActive("bulletList") || editorRef.current?.isActive("orderedList")) return false;
          e.preventDefault(); sendRef.current(); return true;
        }
        return false;
      },
      handlePaste: (_v, e) => {
        const fs = [...(e.clipboardData?.files ?? [])];
        if (fs.length) { addFiles(fs); return true; }
        return false;
      },
    },
    onUpdate: ({ editor: ed }) => setEmpty(ed.isEmpty),
  });
  const editorRef = useRef<Editor | null>(null);
  useEffect(() => { editorRef.current = editor; }, [editor]);
  useEffect(() => { if (reply) editor?.commands.focus(); }, [reply, editor]);
  // Start / stop editing: load the message into the editor, and put back an empty editor afterwards.
  const editingId = editing?.id ?? null;
  useEffect(() => {
    if (!editor) return;
    // Both emit an update, so onUpdate keeps `empty` in step.
    if (editingId) { editor.commands.setContent(editing!.html, { emitUpdate: true }); editor.commands.focus("end"); }
    else editor.commands.clearContent(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editingId, editor]);
  // Only new drops should add files (addFiles changes every render).
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (dropFiles?.length) addFiles(dropFiles); }, [dropFiles]);
  useEffect(() => () => files.forEach((f) => f.url && URL.revokeObjectURL(f.url)), [files]);
  // Placeholder text depends on the announcement switch.
  useEffect(() => { editor?.view.dispatch(editor.state.tr); }, [announce, editor]);

  function addFiles(list: File[]) {
    setErr(null);
    setFiles((cur) => {
      const next = [...cur];
      for (const f of list) {
        if (next.length >= MAX_FILES) { setErr(`Up to ${MAX_FILES} files at a time.`); break; }
        if (!OK_EXT.test(f.name) && !/^image\/(jpeg|png|webp|gif)$/.test(f.type)) { setErr(`${f.name}: only photos, PDF, Word (.docx), Excel (.xlsx) and CSV.`); continue; }
        if (f.size > maxFileMb * 1024 * 1024) { setErr(`${f.name} is larger than ${maxFileMb} MB.`); continue; }
        next.push({ id: crypto.randomUUID(), file: f, url: f.type.startsWith("image/") ? URL.createObjectURL(f) : null });
      }
      return next;
    });
  }

  async function send() {
    if (!editor || busy) return;
    const html = editor.isEmpty ? "" : editor.getHTML();
    if (editing && onSaveEdit) {
      if (!html) { setErr("A message can’t be empty. Delete it instead."); return; }
      setBusy(true); setErr(null);
      const ok = await onSaveEdit(html);
      setBusy(false);
      if (ok) onCancelEdit?.();
      return;
    }
    if (!html && !files.length) return;
    setBusy(true); setErr(null);
    const ok = await onSend({ html, files: files.map((f) => f.file), announcement: announce });
    setBusy(false);
    if (ok) { editor.commands.clearContent(true); setFiles([]); setAnnounce(false); setEmpty(true); editor.commands.focus(); }
  }
  useEffect(() => { sendRef.current = () => void send(); cancelEditRef.current = editing ? onCancelEdit ?? null : null; });

  if (disabledReason) return <div className="chat-composer"><p className="chat-disabled">{disabledReason}</p></div>;
  const canSend = (!empty || files.length > 0) && !busy;

  return (
    <div className={`chat-composer ${announce ? "is-announce" : ""}`}>
      {editing && (
        <div className="chat-reply-bar fade-in" data-testid="edit-bar">
          <Pencil className="h-4 w-4 shrink-0 text-marian" aria-hidden="true" />
          <div className="min-w-0 flex-1"><span className="block text-xs font-bold text-marian">Editing your message</span><span className="block truncate text-sm text-navy/70">Change the text, then save. Esc cancels.</span></div>
          <button type="button" className="chat-tool" onClick={onCancelEdit} aria-label="Cancel editing"><X /></button>
        </div>
      )}
      {reply && !editing && (
        <div className="chat-reply-bar fade-in">
          <CornerUpLeft className="h-4 w-4 shrink-0 text-marian" aria-hidden="true" />
          <div className="min-w-0 flex-1"><span className="block text-xs font-bold text-marian">Replying to {reply.authorName}</span><span className="block truncate text-sm text-navy/70">{reply.text}</span></div>
          <button type="button" className="chat-tool" onClick={onCancelReply} aria-label="Cancel reply"><X /></button>
        </div>
      )}
      {announce && <div className="chat-announce-bar fade-in"><Megaphone className="h-4 w-4" aria-hidden="true" />Announcement: highlighted for everyone and emailed to members who want it.</div>}
      {files.length > 0 && (
        <ul className="chat-pending" aria-label="Files to send">
          {files.map((f) => {
            const Icon = fileIcon(f.file.name);
            return (
              <li key={f.id} className="chat-pending-item fade-in">
                {f.url ? <img src={f.url} alt="" className="h-full w-full object-cover" /> : <div className="flex h-full w-full flex-col items-center justify-center gap-1 p-1.5 text-center"><Icon className="h-6 w-6 text-marian" aria-hidden="true" /><span className="line-clamp-2 break-all text-[10px] font-semibold leading-tight">{f.file.name}</span><span className="text-[10px] text-navy/50">{prettySize(f.file.size)}</span></div>}
                <button type="button" className="chat-pending-x" onClick={() => setFiles((c) => c.filter((x) => x.id !== f.id))} aria-label={`Remove ${f.file.name}`}><X /></button>
              </li>
            );
          })}
        </ul>
      )}
      {tools && editor && <Tools editor={editor} />}
      {err && <p role="alert" className="px-3 pb-1 text-sm text-red-700">{err}</p>}
      <div className="chat-row">
        {!editing && <button type="button" className="chat-icon-btn" onClick={() => input.current?.click()} aria-label="Attach files" title={`Attach photos or files (up to ${maxFileMb} MB each)`}><Paperclip /></button>}
        <input ref={input} type="file" multiple accept={ACCEPT} className="sr-only" data-testid="chat-file" tabIndex={-1} onChange={(e) => { addFiles([...(e.target.files ?? [])]); e.target.value = ""; }} />
        <button type="button" className={`chat-icon-btn ${tools ? "on" : ""}`} onClick={() => setTools((t) => !t)} aria-pressed={tools} aria-label="Formatting" title="Formatting"><Type /></button>
        {isAdmin && !editing && <button type="button" className={`chat-icon-btn announce ${announce ? "on" : ""}`} onClick={() => setAnnounce((a) => !a)} aria-pressed={announce} aria-label="Post as announcement" title="Post as announcement" data-testid="announce-toggle"><Megaphone /></button>}
        <div className="chat-editor">{editor ? <EditorContent editor={editor} /> : <div className="chat-input text-navy/40">Message {groupName}</div>}</div>
        <button type="button" className="chat-send" onClick={() => void send()} disabled={!canSend} aria-busy={busy} aria-label={editing ? "Save changes" : announce ? "Post announcement" : "Send"} data-testid="chat-send">{editing ? <Check /> : <SendHorizontal />}</button>
      </div>
    </div>
  );
}
