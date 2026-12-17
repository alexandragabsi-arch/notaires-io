"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { CalendarCheck, Check, CreditCard, Loader2, ShieldCheck } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { dateFr, estEssaiSansCarte } from "@/lib/offres";

// Page d'abonnement : pour les notaires dont l'essai offert est terminé (ou
// qui veulent ajouter leur carte avant la fin). Le paiement passe par la même
// route que le bandeau de l'espace notaire (/api/subscribe, mode « carte ») :
// le serveur relit la fiche en base, rien n'est pris du navigateur.

const AVANTAGES = [
  "Fiche complète : photo, présentation, domaines et langues",
  "Agenda en ligne : rendez-vous 24h/24, en visio ou au cabinet",
  "Bouton « Prendre RDV » pour le site de votre étude",
  "Rappels automatiques à vos clients",
  "Pièces téléchargeables rattachées au dossier",
];

type Fiche = {
  name: string | null;
  subscription_status: string | null;
  subscription_renewal_at: string | null;
};

export default function PageAbonnement() {
  const [etat, setEtat] = useState<"chargement" | "deconnecte" | "connecte">("chargement");
  const [fiche, setFiche] = useState<Fiche | null>(null);
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  useEffect(() => {
    let annule = false;
    supabase.auth
      .getUser()
      .then(async ({ data }) => {
        if (annule) return;
        const userId = data.user?.id ?? null;
        if (!userId) {
          setEtat("deconnecte");
          return;
        }
        const { data: f } = await supabase
          .from("notaire_profiles")
          .select("name, subscription_status, subscription_renewal_at")
          .eq("user_id", userId)
          .maybeSingle();
        if (annule) return;
        setFiche((f as Fiche | null) ?? null);
        setEtat("connecte");
      })
      .catch(() => {
        if (!annule) setEtat("deconnecte");
      });
    return () => {
      annule = true;
    };
  }, []);

  async function ajouterCarte() {
    setEnvoi(true);
    setErreur("");
    try {
      const { data } = await supabase.auth.getSession();
      const jeton = data.session?.access_token;
      const res = await fetch("/api/subscribe", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(jeton ? { Authorization: `Bearer ${jeton}` } : {}) },
        body: JSON.stringify({ mode: "carte" }),
      });
      const json = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
      if (json.url) {
        window.location.assign(json.url);
        return;
      }
      setErreur(json.error ?? "Impossible d'ouvrir le paiement. Réessayez.");
    } catch {
      setErreur("Impossible d'ouvrir le paiement. Réessayez.");
    }
    setEnvoi(false);
  }

  const statut = fiche?.subscription_status ?? null;
  const actif = statut === "actif" || statut === "active";
  const expire = statut === "expire";
  const essai = estEssaiSansCarte(statut);

  return (
    <section className="bg-[var(--color-tint-blue)] min-h-[70vh] py-14 sm:py-20 px-4">
      <div className="max-w-[640px] mx-auto">
        <div className="text-center mb-8">
          <p className="text-[13px] font-semibold text-[var(--color-accent)] mb-3">Abonnement Notaires.io</p>
          <h1 className="serif text-[30px] sm:text-[40px] font-bold leading-[1.15] tracking-tight text-balance text-[var(--color-text-strong)] mb-3">
            Continuez à recevoir vos rendez-vous en ligne
          </h1>
          <p className="text-[15px] text-[var(--color-muted)] leading-relaxed">
            Ajoutez votre carte pour garder votre fiche complète et votre agenda ouvert.
          </p>
        </div>

        <div className="bg-white rounded-2xl border border-[var(--color-border-soft)] shadow-[0_10px_32px_rgba(28,69,135,0.10)] overflow-hidden">
          <div className="bg-gradient-cta px-7 py-6 text-white">
            <p className="text-[13px] font-semibold opacity-90 mb-1">Abonnement mensuel</p>
            <p className="serif text-[40px] font-bold leading-none">
              119 €<span className="text-[16px] font-semibold opacity-90"> HT / mois</span>
            </p>
            <p className="text-[13px] opacity-90 mt-2">TVA en sus · sans engagement · résiliable à tout moment</p>
          </div>

          <div className="px-7 py-6">
            <ul className="space-y-3 mb-7">
              {AVANTAGES.map((a) => (
                <li key={a} className="flex items-start gap-3 text-[14px] text-[var(--color-text-strong)]">
                  <Check className="w-4 h-4 text-[var(--color-accent)] shrink-0 mt-1" strokeWidth={3} />
                  <span>{a}</span>
                </li>
              ))}
            </ul>

            {etat === "chargement" && (
              <div className="flex justify-center py-3">
                <Loader2 className="w-6 h-6 animate-spin text-[var(--color-accent)]" />
              </div>
            )}

            {etat === "deconnecte" && (
              <>
                <Link
                  href="/connexion?role=notaire"
                  className="w-full inline-flex items-center justify-center gap-2 bg-gradient-cta text-white px-6 py-3.5 rounded-[12px] text-[15px] font-semibold shadow-[var(--shadow-cta)]"
                >
                  <CreditCard className="w-4 h-4" strokeWidth={2.5} />
                  Me connecter pour ajouter ma carte
                </Link>
                <p className="text-[13px] text-[var(--color-muted)] text-center mt-3">
                  Une fois connecté, cliquez sur « Ajouter ma carte » dans votre espace.
                </p>
              </>
            )}

            {etat === "connecte" && actif && (
              <div className="rounded-xl bg-[var(--color-tint-green)] border border-[var(--color-success)] px-4 py-3 flex items-center gap-3">
                <Check className="w-5 h-5 text-[var(--color-success)] shrink-0" strokeWidth={2.5} />
                <p className="text-[14px] text-[var(--color-text-strong)]">
                  <strong>Votre abonnement est actif.</strong> Rien à faire de votre côté.
                </p>
              </div>
            )}

            {etat === "connecte" && !actif && (
              <>
                {fiche?.name && (
                  <p className="text-[14px] text-[var(--color-muted)] mb-4">
                    Fiche : <strong className="text-[var(--color-text-strong)]">{fiche.name}</strong>
                    {essai && fiche.subscription_renewal_at ? ` · accès offert jusqu'au ${dateFr(fiche.subscription_renewal_at)}` : ""}
                    {expire ? " · période offerte terminée" : ""}
                  </p>
                )}
                {fiche ? (
                  <button
                    type="button"
                    onClick={ajouterCarte}
                    disabled={envoi}
                    className="w-full inline-flex items-center justify-center gap-2 bg-gradient-cta text-white px-6 py-3.5 rounded-[12px] text-[15px] font-semibold shadow-[var(--shadow-cta)] disabled:opacity-70"
                  >
                    {envoi ? <Loader2 className="w-4 h-4 animate-spin" strokeWidth={2.5} /> : <CreditCard className="w-4 h-4" strokeWidth={2.5} />}
                    {expire ? "Réactiver mon abonnement" : "Ajouter ma carte et continuer"}
                  </button>
                ) : (
                  <p className="text-[14px] text-[var(--color-muted)]">
                    Aucune fiche n&apos;est rattachée à ce compte. Écrivez-nous à{" "}
                    <a href="mailto:contact@notaires.io" className="text-[var(--color-accent)] font-semibold">contact@notaires.io</a>.
                  </p>
                )}
                {erreur && <p className="text-[13px] text-[var(--color-danger)] mt-3 text-center">{erreur}</p>}
              </>
            )}
          </div>

          <div className="border-t border-[var(--color-border-soft)] px-7 py-4 flex flex-col sm:flex-row gap-3 sm:gap-6 text-[12px] text-[var(--color-muted)]">
            <span className="inline-flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-[var(--color-accent)]" strokeWidth={2.5} />
              Paiement sécurisé par Stripe
            </span>
            <span className="inline-flex items-center gap-2">
              <CalendarCheck className="w-4 h-4 text-[var(--color-accent)]" strokeWidth={2.5} />
              Votre agenda est rouvert dès la carte enregistrée
            </span>
          </div>
        </div>

        <p className="text-[13px] text-[var(--color-muted)] text-center mt-6 leading-relaxed">
          Sans abonnement, votre fiche reste dans l&apos;annuaire dans sa version de base.
          Une question ? <a href="mailto:contact@notaires.io" className="text-[var(--color-accent)] font-semibold">contact@notaires.io</a> · 07 56 83 33 61
        </p>
      </div>
    </section>
  );
}
