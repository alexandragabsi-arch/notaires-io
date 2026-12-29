// Rendez-vous d'un notaire au format iCalendar (RFC 5545), pour s'afficher dans
// l'agenda de son ordinateur : il s'abonne une fois, l'agenda se met à jour seul.
// Uniquement côté serveur.

import type { SupabaseClient } from "@supabase/supabase-js";
import { SITE } from "@/lib/email";
import { estSlotKeyIso } from "@/lib/creneau";
import { lienVisio } from "@/lib/emails/rappel-notaire";

export const JETON_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export interface RdvAgenda {
  id: string;
  slot_key: string;
  modalite: string | null;
  client_nom: string | null;
  client_phone: string | null;
}

/** Jeton du notaire, créé au premier appel ; null si la base ne répond pas. */
export async function jetonAgenda(db: SupabaseClient, notaireId: string): Promise<string | null> {
  const lire = async () =>
    (await db.from("agenda_liens").select("jeton").eq("notaire_id", notaireId).maybeSingle()).data?.jeton as
      | string
      | undefined;
  const existant = await lire();
  if (existant) return existant;
  // Deux créations simultanées : la première gagne, on relit.
  const { error } = await db
    .from("agenda_liens")
    .upsert({ notaire_id: notaireId }, { onConflict: "notaire_id", ignoreDuplicates: true });
  if (error) {
    console.error(`[agenda] Lien non créé pour ${notaireId} : ${error.message}`);
    return null;
  }
  return (await lire()) ?? null;
}

/** Page d'ajout à l'agenda, à envoyer au notaire. */
export function lienPageAgenda(jeton: string): string {
  return `${SITE}/agenda?t=${jeton}`;
}

function texte(s: string): string {
  return s
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r\n|\r|\n/g, "\\n")
    .replace(/[\u0000-\u001f\u007f]/g, "");
}

// Lignes de 75 octets au plus, sans couper un caractère accentué.
function plier(ligne: string): string {
  const morceaux: string[] = [];
  let courant = "";
  let taille = 0;
  for (const c of ligne) {
    const n = Buffer.byteLength(c);
    if (taille + n > 74) {
      morceaux.push(courant);
      courant = "";
      taille = 0;
    }
    courant += c;
    taille += n;
  }
  morceaux.push(courant);
  return morceaux.join("\r\n ");
}

const horodatage = (ms: number) => new Date(ms).toISOString().replace(/[-:]|\.\d{3}/g, "");

export function calendrierIcs(rdvs: RdvAgenda[], dureeMin: number, maintenant = Date.now()): string {
  const lignes = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Notaires.io//Agenda//FR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Notaires.io",
    "X-WR-TIMEZONE:Europe/Paris",
    // Fréquence demandée ; Outlook et Google restent libres d'espacer davantage.
    "REFRESH-INTERVAL;VALUE=DURATION:PT15M",
    "X-PUBLISHED-TTL:PT15M",
  ];
  for (const b of rdvs) {
    if (!estSlotKeyIso(b.slot_key)) continue;
    const debut = Date.parse(b.slot_key);
    const visio = b.modalite === "visio";
    // Ni dossier ni e-mail du client : l'agenda peut être partagé dans l'étude.
    const details = [
      visio ? `Rejoindre la visio : ${lienVisio(b)}` : "Rendez-vous au cabinet",
      b.client_phone ? `Téléphone : ${b.client_phone}` : null,
      `Dossier et pièces : ${SITE}/espace-notaire`,
    ].filter(Boolean).join("\n");
    lignes.push(
      "BEGIN:VEVENT",
      `UID:${b.id}@notaires.io`,
      `DTSTAMP:${horodatage(maintenant)}`,
      `DTSTART:${horodatage(debut)}`,
      `DTEND:${horodatage(debut + dureeMin * 60_000)}`,
      `SUMMARY:${texte(`${b.client_nom || "Client"} – ${visio ? "visio" : "cabinet"} (Notaires.io)`)}`,
      `LOCATION:${texte(visio ? lienVisio(b) : "Au cabinet")}`,
      `DESCRIPTION:${texte(details)}`,
      "CLASS:PRIVATE",
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }
  lignes.push("END:VCALENDAR");
  return lignes.map(plier).join("\r\n") + "\r\n";
}
