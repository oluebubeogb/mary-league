"use client";
import { useId, useState } from "react";
import Link from "next/link";
import { ChevronDown, ScrollText, Landmark, Lightbulb, Megaphone, BookOpen, Users, Mail, Eye } from "lucide-react";
import { BOOKS, type BookDef, type Section } from "@/lib/bible/books";

const SECTIONS: { title: string; testament: "OT" | "NT"; sections: Section[] }[] = [
  { title: "Old Testament", testament: "OT", sections: ["Pentateuch", "Historical", "Wisdom", "Prophets"] },
  { title: "New Testament", testament: "NT", sections: ["Gospels", "Acts", "Letters", "Revelation"] },
];
const SECTION_NAME: Record<Section, string> = {
  Pentateuch: "The Pentateuch",
  Historical: "Historical books",
  Wisdom: "Wisdom books",
  Prophets: "Prophets",
  Gospels: "Gospels",
  Acts: "Acts of the Apostles",
  Letters: "Letters",
  Revelation: "Revelation",
};
const SECTION_ICON: Record<Section, typeof BookOpen> = {
  Pentateuch: ScrollText,
  Historical: Landmark,
  Wisdom: Lightbulb,
  Prophets: Megaphone,
  Gospels: BookOpen,
  Acts: Users,
  Letters: Mail,
  Revelation: Eye,
};

function Category({ s, testament, defaultOpen }: { s: Section; testament: "OT" | "NT"; defaultOpen: boolean }) {
  const books = BOOKS.filter((b) => b.testament === testament && b.section === s);
  const [open, setOpen] = useState(defaultOpen);
  const panelId = useId();
  const Icon = SECTION_ICON[s];
  return (
    <div className="bible-cat" data-open={open ? "true" : "false"}>
      <button
        type="button"
        className="bible-cat-btn"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((o) => !o)}
      >
        <span className="bible-cat-icon" aria-hidden="true"><Icon /></span>
        <span className="min-w-0 flex-1 text-left">
          <span className="block font-semibold text-navy">{SECTION_NAME[s]}</span>
          <span className="muted text-sm">{books.length} {books.length === 1 ? "book" : "books"}</span>
        </span>
        <ChevronDown className="bible-cat-chevron" aria-hidden="true" />
      </button>
      <div id={panelId} className="bible-cat-panel" hidden={!open}>
        <ul className="book-grid" data-testid="book-grid">
          {books.map((b) => (
            <li key={b.code}>
              <BookChip book={b} />
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}

function BookChip({ book: b }: { book: BookDef }) {
  return (
    <Link href={`/bible/${b.slug}`} className="book-tile">
      <span className="font-semibold">{b.name}</span>
      {b.douay !== b.name && <small>Douay: {b.douay}</small>}
      {b.deutero && <small className="text-marian!">{b.deutero === "book" ? "Deuterocanonical" : "With Greek additions"}</small>}
    </Link>
  );
}

/** Old and New Testament book lists, grouped as they were, in collapsible categories. */
export function BibleCategories() {
  return (
    <>
      {SECTIONS.map((t, ti) => (
        <section key={t.title} className="mt-10" aria-labelledby={`h-${t.testament}`}>
          <h2 id={`h-${t.testament}`} className="text-2xl font-semibold">
            {t.title}{" "}
            <span className="muted text-base font-normal">({BOOKS.filter((b) => b.testament === t.testament).length} books)</span>
          </h2>
          <div className="mt-4 grid gap-2">
            {t.sections.map((s, i) => (
              <Category key={s} s={s} testament={t.testament} defaultOpen={ti === 0 && i === 0} />
            ))}
          </div>
        </section>
      ))}
    </>
  );
}
