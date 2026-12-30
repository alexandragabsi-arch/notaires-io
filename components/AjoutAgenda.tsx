"use client";

import { useState } from "react";
import { CalendarDays, Check, Copy } from "lucide-react";

const HOTE = "notaires.io";

/** Choix de l'agenda : un clic, puis les rendez-vous arrivent seuls. */
export default function AjoutAgenda({ jeton }: { jeton: string | null }) {
  const [copie, setCopie] = useState(false);

  if (!jeton) {
    return (
      <div className="max-w-[640px] mx-auto px-6 py-16 text-center">
        <h1 className="serif text-[28px] font-bold text-[var(--color-text-strong)] mb-3">Lien invalide</h1>
        <p className="text-[15px] text-[var(--color-muted)]">
          Retrouvez votre lien d&apos;agenda dans votre <a href="/espace-notaire" className="font-semibold text-[var(--color-accent)]">espace notaire</a>.
        </p>
      </div>
    );
  }

  const flux = `${HOTE}/api/agenda/${jeton}.ics`;
  const https = `https://${flux}`;
  const webcal = `webcal://${flux}`;
  const choix = [
    { nom: "Outlook sur ordinateur", aide: "Outlook s'ouvre : cliquez sur « Oui ».", href: webcal },
    {
      nom: "Outlook en ligne (Microsoft 365)",
      aide: "Cliquez sur « Importer » ou « S'abonner ».",
      href: `https://outlook.office.com/calendar/0/addfromweb?url=${encodeURIComponent(https)}&name=Notaires.io`,
    },
    {
      nom: "Google Agenda",
      aide: "Cliquez sur « Ajouter ».",
      href: `https://calendar.google.com/calendar/r?cid=${encodeURIComponent(webcal)}`,
    },
    { nom: "Calendrier Apple (Mac)", aide: "Cliquez sur « S'abonner ».", href: webcal },
  ];

  return (
    <div className="max-w-[640px] mx-auto px-6 py-14">
      <h1 className="serif text-[28px] sm:text-[32px] font-bold text-[var(--color-text-strong)] mb-3">
        Vos rendez-vous dans votre agenda
      </h1>
      <p className="text-[15px] text-[var(--color-muted)] mb-8">
        Choisissez votre agenda. À faire une seule fois : vos rendez-vous Notaires.io s&apos;y affichent ensuite tout seuls,
        et disparaissent s&apos;ils sont annulés.
      </p>
      <div className="flex flex-col gap-3">
        {choix.map((c) => (
          <a
            key={c.nom}
            href={c.href}
            {...(c.href.startsWith("https") ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            className="flex items-center gap-4 bg-white border border-[var(--color-border)] rounded-2xl px-5 py-4 hover:border-[var(--color-accent)] transition-colors"
          >
            <CalendarDays className="w-5 h-5 text-[var(--color-accent)] shrink-0" />
            <span>
              <span className="block font-semibold text-[15px] text-[var(--color-text-strong)]">{c.nom}</span>
              <span className="block text-[13px] text-[var(--color-muted)]">{c.aide}</span>
            </span>
          </a>
        ))}
      </div>
      <div className="mt-8">
        <p className="text-[14px] text-[var(--color-muted)] mb-2">
          Autre agenda : copiez ce lien et collez-le dans « Ajouter un calendrier à partir d&apos;Internet ».
        </p>
        <div className="flex gap-2">
          <input
            readOnly
            value={https}
            aria-label="Lien de votre agenda"
            onFocus={(e) => e.currentTarget.select()}
            className="flex-1 min-w-0 border border-[var(--color-border)] rounded-[10px] px-3 py-2 text-[13px] text-[var(--color-text-strong)]"
          />
          <button
            type="button"
            onClick={() => navigator.clipboard.writeText(https).then(() => setCopie(true), () => {})}
            className="inline-flex items-center gap-2 bg-gradient-cta text-white px-4 py-2 rounded-[10px] text-[14px] font-semibold"
          >
            {copie ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            {copie ? "Copié" : "Copier"}
          </button>
        </div>
      </div>
      <p className="text-[13px] text-[var(--color-muted)] mt-8">
        Ce lien est personnel : il affiche le nom et le téléphone de vos clients, ne le partagez pas. Votre agenda actualise les rendez-vous
        à son rythme, parfois après plusieurs heures. Vous êtes toujours prévenu par e-mail dès la réservation.
      </p>
    </div>
  );
}
