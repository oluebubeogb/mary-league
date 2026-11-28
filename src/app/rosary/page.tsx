import { RosaryView } from "@/components/rosary/RosaryView";
import { rememberedUnit } from "@/lib/unit-context";

export const metadata = { title: "Pray the rosary", description: "The Holy Rosary in English, Igbo, Yoruba, Hausa and local dialects, with audio recorded by members. Works offline." };

/** /rosary follows the place chosen in the header (national if none). Units also have /<unit>/rosary. */
export default async function RosaryPage() {
  return <RosaryView unit={await rememberedUnit()} />;
}
