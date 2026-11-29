"use client";
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { ArrowLeft, Info, Pin, PinOff, CornerUpLeft, SmilePlus, Trash2, Copy, MoreHorizontal, Megaphone, ChevronDown, Download, X, ExternalLink, Users, Loader2, Pencil } from "lucide-react";
import type { ChatMessage } from "@/lib/chat";
import { dayLabel, sameDay, timeOf } from "@/lib/chat-time";
import { prettySize } from "@/lib/chat-files";
import { mediaUrl } from "@/lib/media-url";
import { ChatComposer, fileIcon, type ReplyTarget, type EditTarget } from "./ChatComposer";

const REACTIONS = ["🙏", "❤️", "👍", "😂", "🎉", "😮"];
const POLL_MS = 4000;

type Init = { messages: ChatMessage[]; more: boolean; pinned: ChatMessage[]; serverTime: string };
type Props = {
  groupId: string; meId: string; isAdmin: boolean; canPost: boolean; disabledReason?: string | null;
  name: string; subtitle: string; avatar: React.ReactNode; init: Init; focusId?: string | null;
  /** CHAT_MAX_FILE_MB, passed from the server so the browser enforces the same limit. */
  maxFileMb: number;
};


/** Scroll a list to the bottom, or to `fromBottom` px above it (keeps position when older messages load). */
function scrollTo(el: HTMLElement | null, fromBottom = 0) { if (el) el.scrollTop = el.scrollHeight - fromBottom; }

function Avatar({ m, size = 32 }: { m: ChatMessage; size?: number }) {
  const url = mediaUrl(m.author?.avatar);
  const name = m.author?.name ?? "?";
  if (url) return <img src={url} alt="" width={size} height={size} className="chat-avatar" style={{ width: size, height: size }} />;
  const ini = name.split(/\s+/).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
  return <span className="chat-avatar chat-avatar-ini" style={{ width: size, height: size }} aria-hidden="true">{ini}</span>;
}

function Attachments({ m, onOpen }: { m: ChatMessage; onOpen: (src: string, name: string, dl: string) => void }) {
  const imgs = m.attachments.filter((a) => a.kind === "image");
  const docs = m.attachments.filter((a) => a.kind !== "image");
  return (
    <>
      {imgs.length > 0 && (
        <div className={`chat-images n${Math.min(imgs.length, 4)}`}>
          {imgs.slice(0, 4).map((a, i) => (
            <button key={a.id} type="button" className="chat-image" onClick={() => onOpen(a.url, a.name, a.url)} aria-label={`Open picture ${a.name}`}
              style={imgs.length === 1 && a.width && a.height ? { aspectRatio: `${a.width} / ${a.height}` } : undefined}>
              <img src={a.thumb ?? a.url} alt={a.name} loading="lazy" />
              {i === 3 && imgs.length > 4 && <span className="chat-image-more">+{imgs.length - 4}</span>}
            </button>
          ))}
        </div>
      )}
      {docs.map((a) => {
        const Icon = fileIcon(a.name);
        const label = a.kind === "pdf" ? "PDF" : a.kind === "docx" ? "Word" : a.kind === "xlsx" ? "Excel" : "CSV";
        return (
          <a key={a.id} href={a.kind === "pdf" ? a.url : `${a.url}?dl=1`} target={a.kind === "pdf" ? "_blank" : undefined} rel="noopener" className={`chat-file kind-${a.kind}`} download={a.kind === "pdf" ? undefined : a.name} data-testid="chat-file-card">
            {a.thumb ? <img src={a.thumb} alt="" className="chat-file-thumb" loading="lazy" /> : null}
            <span className="chat-file-row">
              <span className="chat-file-icon" aria-hidden="true"><Icon /></span>
              <span className="min-w-0 flex-1"><span className="block truncate font-semibold">{a.name}</span><span className="block text-xs opacity-70">{label} · {prettySize(a.size)}</span></span>
              {a.kind === "pdf" ? <ExternalLink className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" /> : <Download className="h-4 w-4 shrink-0 opacity-60" aria-hidden="true" />}
            </span>
          </a>
        );
      })}
    </>
  );
}

export function ChatRoom({ groupId, meId, isAdmin, canPost, disabledReason, name, subtitle, avatar, init, focusId, maxFileMb }: Props) {
  const [msgs, setMsgs] = useState<ChatMessage[]>(init.messages);
  const [pinned, setPinned] = useState<ChatMessage[]>(init.pinned);
  const [more, setMore] = useState(init.more);
  const [loadingOld, setLoadingOld] = useState(false);
  const [reply, setReply] = useState<ReplyTarget | null>(null);
  const [editing, setEditing] = useState<EditTarget | null>(null);
  const [menu, setMenu] = useState<string | null>(null);
  const [menuUp, setMenuUp] = useState(true);
  const openMenu = (id: string, el: HTMLElement) => {
    const box = list.current?.getBoundingClientRect(); const r = el.getBoundingClientRect();
    setMenuUp(!box || r.top - box.top > 260);
    setMenu(id);
  };
  const [pinIdx, setPinIdx] = useState(0);
  const [toast, setToast] = useState<string | null>(null);
  const [newBelow, setNewBelow] = useState(0);
  const [lightbox, setLightbox] = useState<{ src: string; name: string; dl: string } | null>(null);
  const [drop, setDrop] = useState<File[] | null>(null);
  const [dragging, setDragging] = useState(false);
  const since = useRef(init.serverTime);
  const list = useRef<HTMLDivElement>(null);
  const atBottom = useRef(true);
  const keepScroll = useRef<number | null>(null);
  const shell = useRef<HTMLDivElement>(null);

  // Fill the viewport below the site header, whatever its height on this screen.
  useLayoutEffect(() => {
    const fit = () => { const el = shell.current; if (el) el.style.setProperty("--chat-top", `${Math.max(0, el.getBoundingClientRect().top + window.scrollY)}px`); };
    window.scrollTo(0, 0); fit();
    window.addEventListener("resize", fit);
    const ro = new ResizeObserver(fit); const hdr = document.querySelector("header"); if (hdr) ro.observe(hdr);
    return () => { window.removeEventListener("resize", fit); ro.disconnect(); };
  }, []);

  const flash = useCallback((t: string) => { setToast(t); setTimeout(() => setToast(null), 3200); }, []);
  const scrollToBottom = useCallback((smooth = false) => { const el = list.current; if (el) el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" }); setNewBelow(0); }, []);

  const merge = useCallback((incoming: ChatMessage[], mode: "append" | "prepend" = "append") => {
    if (!incoming.length) return;
    setMsgs((cur) => {
      const by = new Map(cur.map((m) => [m.id, m]));
      let added = 0;
      for (const m of incoming) { if (!by.has(m.id)) added++; by.set(m.id, m); }
      if (mode === "append" && added && !atBottom.current) setNewBelow((n) => n + incoming.filter((m) => !cur.some((c) => c.id === m.id) && m.author?.id !== meId).length);
      return [...by.values()].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    });
  }, [meId]);

  // First paint: jump to the newest message (or the one in ?m=).
  useLayoutEffect(() => {
    if (focusId) { const el = document.getElementById(`m-${focusId}`); if (el) { el.scrollIntoView({ block: "center" }); el.classList.add("chat-flash"); return; } }
    scrollTo(list.current);
  }, [focusId]);
  // Keep the bottom in view when new messages arrive and we were already there; keep position when older ones load.
  useLayoutEffect(() => {
    const el = list.current; if (!el) return;
    if (keepScroll.current != null) { scrollTo(el, keepScroll.current); keepScroll.current = null; return; }
    if (atBottom.current) scrollTo(el);
  }, [msgs]);

  // Polling (pauses in background tabs).
  useEffect(() => {
    let stop = false; let timer: ReturnType<typeof setTimeout>;
    const tick = async () => {
      if (document.visibilityState === "visible") {
        try {
          const r = await fetch(`/api/groups/${groupId}/messages?since=${encodeURIComponent(new Date(new Date(since.current).getTime() - 1500).toISOString())}&read=1`, { cache: "no-store" });
          if (r.ok) { const d = await r.json(); merge(d.messages); if (d.pinned) setPinned(d.pinned); since.current = d.serverTime; }
        } catch { /* offline: try again */ }
      }
      if (!stop) timer = setTimeout(tick, POLL_MS);
    };
    timer = setTimeout(tick, POLL_MS);
    const onVis = () => { if (document.visibilityState === "visible") { clearTimeout(timer); void tick(); } };
    document.addEventListener("visibilitychange", onVis);
    void fetch(`/api/groups/${groupId}/read`, { method: "POST" }).catch(() => {});
    return () => { stop = true; clearTimeout(timer); document.removeEventListener("visibilitychange", onVis); };
  }, [groupId, merge]);

  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => { if (e instanceof KeyboardEvent ? e.key === "Escape" : !(e.target as HTMLElement).closest(".chat-menu, .chat-more")) setMenu(null); };
    document.addEventListener("mousedown", close); document.addEventListener("keydown", close);
    return () => { document.removeEventListener("mousedown", close); document.removeEventListener("keydown", close); };
  }, [menu]);

  async function loadOlder() {
    if (!msgs.length || loadingOld) return;
    setLoadingOld(true);
    const r = await fetch(`/api/groups/${groupId}/messages?before=${encodeURIComponent(msgs[0].createdAt)}`, { cache: "no-store" });
    if (r.ok) { const d = await r.json(); keepScroll.current = (list.current?.scrollHeight ?? 0) - (list.current?.scrollTop ?? 0); merge(d.messages, "prepend"); setMore(d.more); }
    setLoadingOld(false);
  }

  async function send(o: { html: string; files: File[]; announcement: boolean }) {
    const fd = new FormData();
    fd.set("body", o.html); fd.set("kind", o.announcement ? "announcement" : "message");
    if (reply) fd.set("replyTo", reply.id);
    for (const f of o.files) fd.append("files", f, f.name);
    try {
      const r = await fetch(`/api/groups/${groupId}/messages`, { method: "POST", body: fd });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { flash(d.error ?? "Couldn’t send. Try again."); return false; }
      atBottom.current = true; merge([d.message]); setReply(null);
      setTimeout(() => scrollToBottom(true), 30);
      return true;
    } catch { flash("You seem to be offline. Your message wasn’t sent."); return false; }
  }

  async function act(m: ChatMessage, body: Record<string, string>) {
    setMenu(null);
    const r = await fetch(`/api/groups/${groupId}/messages/${m.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { flash(d.error ?? "That didn’t work."); return; }
    merge([d.message]); setPinned(d.pinned);
    if (body.action === "pin") flash("Pinned for everyone.");
  }
  async function saveEdit(html: string): Promise<boolean> {
    if (!editing) return false;
    try {
      const r = await fetch(`/api/groups/${groupId}/messages/${editing.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action: "edit", body: html }) });
      const d = await r.json().catch(() => ({}));
      if (!r.ok) { flash(d.error ?? "Couldn’t save the change."); return false; }
      merge([d.message]); setPinned(d.pinned); flash("Message edited.");
      return true;
    } catch { flash("You seem to be offline. The change wasn’t saved."); return false; }
  }
  async function remove(m: ChatMessage) {
    setMenu(null);
    if (!window.confirm("Delete this message for everyone?")) return;
    const r = await fetch(`/api/groups/${groupId}/messages/${m.id}`, { method: "DELETE" });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) { flash(d.error ?? "Couldn’t delete."); return; }
    merge([d.message]); setPinned(d.pinned);
  }
  function jumpTo(id: string) {
    const el = document.getElementById(`m-${id}`);
    if (!el) { flash("That message is further up. Load earlier messages to see it."); return; }
    el.scrollIntoView({ behavior: "smooth", block: "center" });
    el.classList.remove("chat-flash"); void el.offsetWidth; el.classList.add("chat-flash");
  }
  const replyTo = (m: ChatMessage) => setReply({ id: m.id, authorName: m.author?.name ?? "Someone", text: m.text.slice(0, 140) || (m.attachments.length ? "📎 Attachment" : "") });

  const pin = pinned[Math.min(pinIdx, pinned.length - 1)];

  return (
    <div ref={shell} className="chat-shell" data-testid="chat-room"
      onDragOver={(e) => { if (canPost && e.dataTransfer.types.includes("Files")) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={(e) => { if (e.currentTarget === e.target) setDragging(false); }}
      onDrop={(e) => { if (!canPost) return; e.preventDefault(); setDragging(false); setDrop([...e.dataTransfer.files]); }}>
      <header className="chat-head">
        <Link href="/groups" className="chat-icon-btn" aria-label="All groups"><ArrowLeft /></Link>
        <Link href={`/groups/${groupId}/info`} className="flex min-w-0 flex-1 items-center gap-3 no-underline">
          {avatar}
          <span className="min-w-0"><span className="block truncate font-bold text-navy" data-testid="chat-title">{name}</span><span className="flex items-center gap-1 truncate text-xs text-navy/55"><Users className="h-3 w-3" aria-hidden="true" />{subtitle}</span></span>
        </Link>
        <Link href={`/groups/${groupId}/info`} className="chat-icon-btn" aria-label="Group info"><Info /></Link>
      </header>

      {pin && (
        <div className="chat-pinbar fade-in" data-testid="pinned-bar">
          <button type="button" className="flex min-w-0 flex-1 items-center gap-2.5 text-left" onClick={() => { jumpTo(pin.id); setPinIdx((i) => (i + 1) % pinned.length); }} aria-label="Go to pinned message">
            <span className="chat-pin-ticks" aria-hidden="true">{pinned.map((p, i) => <i key={p.id} className={i === Math.min(pinIdx, pinned.length - 1) ? "on" : ""} />)}</span>
            <Pin className="h-4 w-4 shrink-0 rotate-45 text-marian" aria-hidden="true" />
            <span className="min-w-0"><span className="block text-[11px] font-bold uppercase tracking-wider text-marian">Pinned{pinned.length > 1 ? ` · ${Math.min(pinIdx, pinned.length - 1) + 1} of ${pinned.length}` : ""}</span>
              <span className="block truncate text-sm text-navy/80">{pin.kind === "announcement" ? "📣 " : ""}{pin.text || "📎 Attachment"}</span></span>
          </button>
          {isAdmin && <button type="button" className="chat-icon-btn small" onClick={() => act(pin, { action: "unpin" })} aria-label="Unpin"><PinOff /></button>}
        </div>
      )}

      <div ref={list} className="chat-list" role="log" aria-live="polite" aria-label={`Messages in ${name}`} onScroll={(e) => { const el = e.currentTarget; atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80; if (atBottom.current) setNewBelow(0); }}>
        <div className="chat-inner">
          {more ? <button type="button" className="chat-older" onClick={loadOlder} disabled={loadingOld}>{loadingOld ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : null}Load earlier messages</button>
            : <div className="chat-start"><span className="icon-bubble" aria-hidden="true"><Users /></span><p className="font-serif text-lg text-navy">The beginning of {name}</p><p className="text-sm muted">Be kind, pray for one another, and keep it about the League.</p></div>}
          {msgs.map((m, i) => {
            const prev = msgs[i - 1];
            const newDay = !prev || !sameDay(prev.createdAt, m.createdAt);
            const mine = m.author?.id === meId;
            const grouped = !newDay && prev && prev.author?.id === m.author?.id && prev.kind === "message" && m.kind === "message" && !prev.deleted
              && new Date(m.createdAt).getTime() - new Date(prev.createdAt).getTime() < 5 * 60_000;
            const canDelete = mine || isAdmin;
            const menuOpen = menu === m.id;
            return (
              <div key={m.id}>
                {newDay && <div className="chat-day"><span>{dayLabel(m.createdAt)}</span></div>}
                <div id={`m-${m.id}`} className={`chat-msg ${mine ? "mine" : ""} ${menuOpen ? "menu-open" : ""} ${grouped ? "grouped" : ""} ${m.kind === "announcement" ? "announce" : ""} ${m.deleted ? "deleted" : ""}`} data-testid="chat-message">
                  {!mine && m.kind !== "announcement" && <div className="chat-msg-avatar">{!grouped && <Avatar m={m} />}</div>}
                  <div className="chat-msg-body">
                    {m.kind === "announcement" && !m.deleted && <div className="chat-announce-head"><Megaphone className="h-4 w-4" aria-hidden="true" />Announcement<span className="font-normal opacity-75">· {m.author?.name ?? "An admin"}</span></div>}
                    <div className="chat-bubble">
                      {!mine && !grouped && m.kind !== "announcement" && <div className="chat-author">{m.author?.name ?? "Former member"}</div>}
                      {m.replyTo && !m.deleted && (
                        <button type="button" className="chat-quote" onClick={() => jumpTo(m.replyTo!.id)}><span className="font-bold">{m.replyTo.authorName}</span><span className="line-clamp-2">{m.replyTo.text}</span></button>
                      )}
                      {m.deleted ? <p className="italic opacity-60">This message was deleted.</p> : (
                        <>
                          {m.attachments.length > 0 && <Attachments m={m} onOpen={(src, n, dl) => setLightbox({ src, name: n, dl })} />}
                          {m.html && <div className="chat-text" dangerouslySetInnerHTML={{ __html: m.html }} />}
                          {m.preview && (
                            <a href={m.preview.url} target="_blank" rel="noopener noreferrer nofollow" className="chat-preview" data-testid="link-preview">
                              {m.preview.imageUrl && <img src={m.preview.imageUrl} alt="" loading="lazy" />}
                              <span className="block p-2.5"><span className="block text-[11px] font-bold uppercase tracking-wide opacity-60">{m.preview.siteName}</span><span className="line-clamp-2 block font-semibold">{m.preview.title}</span>{m.preview.description && <span className="mt-0.5 line-clamp-2 block text-sm opacity-75">{m.preview.description}</span>}</span>
                            </a>
                          )}
                        </>
                      )}
                      <span className="chat-meta">{m.pinned && <Pin className="h-3 w-3 rotate-45" aria-label="Pinned" />}{m.edited && "edited · "}{timeOf(m.createdAt)}</span>
                    </div>
                    {m.reactions.length > 0 && (
                      <div className="chat-reactions">
                        {m.reactions.map((r) => (
                          <button key={r.emoji} type="button" className={`chat-react ${r.mine ? "mine" : ""}`} onClick={() => canPost && act(m, { action: "react", emoji: r.emoji })} title={r.names.join(", ")} aria-label={`${r.emoji} ${r.count}${r.mine ? ", including you" : ""}`} aria-pressed={r.mine}>
                            <span>{r.emoji}</span>{r.count}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                  {!m.deleted && canPost && (
                    <div className="chat-actions">
                      <button type="button" className="chat-more" onClick={(e) => (menuOpen ? setMenu(null) : openMenu(m.id, e.currentTarget))} aria-label="Message options" aria-expanded={menuOpen} data-testid="msg-menu"><MoreHorizontal /></button>
                      {menuOpen && (
                        <div className={`chat-menu fade-in ${menuUp ? "up" : "down"}`} role="menu">
                          <div className="chat-menu-emoji">{REACTIONS.map((e) => <button key={e} type="button" role="menuitem" onClick={() => act(m, { action: "react", emoji: e })} aria-label={`React ${e}`}>{e}</button>)}</div>
                          <button type="button" role="menuitem" className="menu-item" onClick={() => { replyTo(m); setMenu(null); }}><CornerUpLeft />Reply</button>
                          {m.html && <button type="button" role="menuitem" className="menu-item" onClick={() => { void navigator.clipboard?.writeText(m.text); setMenu(null); flash("Copied."); }}><Copy />Copy text</button>}
                          {isAdmin && (m.pinned
                            ? <button type="button" role="menuitem" className="menu-item" onClick={() => act(m, { action: "unpin" })}><PinOff />Unpin</button>
                            : <button type="button" role="menuitem" className="menu-item" onClick={() => act(m, { action: "pin" })} data-testid="pin-msg"><Pin />Pin for everyone</button>)}
                          {mine && m.html && canPost && <button type="button" role="menuitem" className="menu-item" onClick={() => { setReply(null); setEditing({ id: m.id, html: m.html }); setMenu(null); }} data-testid="edit-msg"><Pencil />Edit</button>}
                          {canDelete && <button type="button" role="menuitem" className="menu-item text-red-700" onClick={() => remove(m)}><Trash2 />Delete</button>}
                        </div>
                      )}
                      <button type="button" className="chat-quick" onClick={() => replyTo(m)} aria-label="Reply"><CornerUpLeft /></button>
                      <button type="button" className="chat-quick" onClick={(e) => openMenu(m.id, e.currentTarget)} aria-label="React"><SmilePlus /></button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {newBelow > 0 && <button type="button" className="chat-new-pill fade-in" onClick={() => scrollToBottom(true)}><ChevronDown className="h-4 w-4" aria-hidden="true" />{newBelow} new message{newBelow === 1 ? "" : "s"}</button>}
      {toast && <div className="chat-toast fade-in" role="status">{toast}</div>}
      {dragging && <div className="chat-drop" aria-hidden="true"><span>Drop files to share them</span></div>}

      <ChatComposer groupName={name} isAdmin={isAdmin} reply={reply} onCancelReply={() => setReply(null)} onSend={send} maxFileMb={maxFileMb}
        editing={editing} onCancelEdit={() => setEditing(null)} onSaveEdit={saveEdit} disabledReason={canPost ? null : (disabledReason ?? "You can read this group but not post in it.")} dropFiles={drop} />

      {lightbox && (
        <div className="chat-lightbox fade-in" role="dialog" aria-modal="true" aria-label={lightbox.name} onClick={() => setLightbox(null)}>
          <img src={lightbox.src} alt={lightbox.name} onClick={(e) => e.stopPropagation()} />
          <div className="chat-lightbox-bar">
            <span className="truncate">{lightbox.name}</span>
            <a href={lightbox.dl} download={lightbox.name} className="chat-icon-btn light" onClick={(e) => e.stopPropagation()} aria-label="Download"><Download /></a>
            <button type="button" className="chat-icon-btn light" onClick={() => setLightbox(null)} aria-label="Close"><X /></button>
          </div>
        </div>
      )}
    </div>
  );
}
