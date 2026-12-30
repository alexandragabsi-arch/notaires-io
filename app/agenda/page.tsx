import type { Metadata } from "next";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AjoutAgenda from "@/components/AjoutAgenda";
import { JETON_RE } from "@/lib/agenda";
import { supabaseAdmin } from "@/lib/notaire-email-serveur";

// Page privée « Vos rendez-vous dans votre agenda », ouverte depuis l'e-mail de
// réservation ou l'espace notaire. Sans connexion : le jeton fait foi.

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Vos rendez-vous dans votre agenda",
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

export default async function Page({ searchParams }: { searchParams: Promise<{ t?: string | string[] }> }) {
  const { t } = await searchParams;
  let jeton: string | null = null;
  if (typeof t === "string" && JETON_RE.test(t)) {
    const { data } = await supabaseAdmin().from("agenda_liens").select("jeton").eq("jeton", t).maybeSingle();
    jeton = (data?.jeton as string | undefined) ?? null;
  }
  return (
    <>
      <Header />
      <main className="flex-1">
        <AjoutAgenda jeton={jeton} />
      </main>
      <Footer />
    </>
  );
}
