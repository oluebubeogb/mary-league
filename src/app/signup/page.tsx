import { db, schema } from "@/db";
import { asc, eq } from "drizzle-orm";
import { SignupChat } from "./SignupChat";
import { redirect } from "next/navigation";
import { getViewer } from "@/lib/auth";
import { googleConfigured } from "@/lib/google";
import { GoogleButton, OrDivider } from "@/components/auth/GoogleButton";
import { Logo } from "@/components/Header";

export const metadata = { title: "Join" };

export default async function Signup() {
  if (await getViewer()) redirect("/account");
  const dioceses = await db.select({ id: schema.units.id, name: schema.units.name }).from(schema.units).where(eq(schema.units.level, "diocese")).orderBy(asc(schema.units.shortName));
  return (
    <div className="auth-bg">
      <div className="container-page max-w-xl py-8">
        <div className="fade-up flex justify-center"><Logo size={64} className="float-soft" /></div>
        <h1 className="fade-up mt-3 text-center text-3xl font-semibold" style={{ animationDelay: "60ms" }}>Join the Mary League Girls</h1>
        <p className="fade-up mt-1 text-center muted" style={{ animationDelay: "100ms" }}>A few quick questions, one at a time.</p>
        {googleConfigured() && (
          <div className="fade-up mx-auto mt-5 max-w-sm space-y-4" style={{ animationDelay: "140ms" }}>
            <GoogleButton label="Sign up with Google" />
            <OrDivider text="or chat with us" />
          </div>
        )}
        <div className="fade-up" style={{ animationDelay: "180ms" }}><SignupChat dioceses={dioceses} /></div>
      </div>
    </div>
  );
}
