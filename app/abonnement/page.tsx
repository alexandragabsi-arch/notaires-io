import type { Metadata } from "next";
import Header from "@/components/Header";
import PageAbonnement from "@/components/PageAbonnement";
import Footer from "@/components/Footer";

export const metadata: Metadata = {
  title: "Abonnement",
  description: "Ajoutez votre carte pour continuer à recevoir vos rendez-vous en ligne avec Notaires.io.",
  alternates: { canonical: "/abonnement" },
  // Page de service réservée aux notaires.
  robots: { index: false, follow: false },
};

export default function AbonnementPage() {
  return (
    <>
      <Header />
      <main className="flex-1">
        <PageAbonnement />
      </main>
      <Footer />
    </>
  );
}
