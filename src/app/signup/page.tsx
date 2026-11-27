import { db, schema } from "@/db";
import { asc, eq } from "drizzle-orm";
import { SignupChat } from "./SignupChat";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";

export const metadata = { title: "Join" };

export default async function Signup() {
  if (await getViewer()) redirect("/account");
  const dioceses = await db.select({ id: schema.units.id, name: schema.units.name }).from(schema.units).where(eq(schema.units.level, "diocese")).orderBy(asc(schema.units.shortName));
  return (
    <div className="container-page max-w-xl py-8">
      <h1 className="text-center text-3xl font-semibold">Join the Mary League Girls</h1>
      <p className="mt-1 text-center muted">A few quick questions, one at a time.</p>
      <SignupChat dioceses={dioceses} />
    </div>
  );
}
