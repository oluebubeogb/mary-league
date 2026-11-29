import { redirect } from "next/navigation";
import { ReadingsView } from "@/components/bible/ReadingsView";
import { lagosToday, parseIso } from "@/lib/liturgy/calendar";

export const metadata = { title: "Today’s Mass readings" };
export const dynamic = "force-dynamic";

export default async function Today({ searchParams }: { searchParams: Promise<{ date?: string }> }) {
  const { date } = await searchParams;
  if (date && parseIso(date)) redirect(`/readings/${date}`);
  return <ReadingsView date={lagosToday()} />;
}
