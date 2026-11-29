import { notFound } from "next/navigation";
import { ReadingsView } from "@/components/bible/ReadingsView";
import { parseIso, prettyDate, liturgicalDay } from "@/lib/liturgy/calendar";

export const dynamic = "force-dynamic";

const valid = (d: string) => { const p = parseIso(d); return !!p && p.getUTCFullYear() >= 1970 && p.getUTCFullYear() <= 2199; };

export async function generateMetadata({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!valid(date)) return { title: "Mass readings" };
  return { title: `Mass readings · ${prettyDate(date)}`, description: liturgicalDay(date).title };
}

export default async function ReadingsDay({ params }: { params: Promise<{ date: string }> }) {
  const { date } = await params;
  if (!valid(date)) notFound();
  return <ReadingsView date={date} />;
}
