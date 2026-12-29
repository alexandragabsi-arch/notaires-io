"use client";

import { useState } from "react";
import { CalendarDays, Loader2 } from "lucide-react";
import { supabase } from "@/lib/supabase";

/** Espace notaire : ouvre la page d'ajout à l'agenda de l'ordinateur. */
export default function LienAgenda({ notaireId }: { notaireId: string }) {
  const [envoi, setEnvoi] = useState(false);
  const [erreur, setErreur] = useState("");

  async function ouvrir() {
    setEnvoi(true);
    setErreur("");
    try {
      const { data } = await supabase.auth.getSession();
      const res = await fetch("/api/notaire/agenda", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session?.access_token ?? ""}` },
        body: JSON.stringify({ notaireId }),
      });
      const corps = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !corps.url) throw new Error(corps.error);
      window.location.assign(corps.url);
    } catch (e) {
      setErreur((e as Error).message || "Lien indisponible, réessayez.");
      setEnvoi(false);
    }
  }

  return (
    <div className="bg-white border border-[var(--color-border)] rounded-2xl px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-4">
      <div className="flex-1">
        <p className="font-bold text-[15px] text-[var(--color-text-strong)]">Vos rendez-vous dans votre agenda</p>
        <p className="text-[13px] text-[var(--color-muted)]">
          Outlook, Google Agenda ou Apple : à relier une seule fois, sur votre ordinateur.
        </p>
        {erreur && <p role="alert" className="text-[13px] text-red-600 mt-1">{erreur}</p>}
      </div>
      <button
        type="button"
        onClick={ouvrir}
        disabled={envoi}
        className="inline-flex items-center justify-center gap-2 bg-gradient-cta text-white px-5 py-2.5 rounded-[10px] text-[14px] font-semibold disabled:opacity-60"
      >
        {envoi ? <Loader2 className="w-4 h-4 animate-spin" /> : <CalendarDays className="w-4 h-4" />}
        Relier mon agenda
      </button>
    </div>
  );
}
