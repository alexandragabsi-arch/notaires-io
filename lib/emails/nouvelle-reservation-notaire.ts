// Avis de nouvelle réservation envoyé au notaire, quelle que soit l'origine du
// rendez-vous (site, connecteur MCP ou app iOS).

import { emailButton, emailLayout, SITE } from "@/lib/email";
import { dateLongue, echapper } from "@/lib/emails/confirmation-rdv";
import { lienVisio, type RdvPourRappel } from "@/lib/emails/rappel-notaire";
import { OUVERTURE_SALLE_MIN } from "@/lib/visio";

export function sujetNouvelleReservation(b: Pick<RdvPourRappel, "slot_key" | "slot_label">): string {
  return `[Notaires.io] Nouvelle réservation — ${b.slot_key ? dateLongue(b.slot_key) : b.slot_label ?? ""}`;
}

export function emailNouvelleReservation(b: RdvPourRappel, lienAgenda: string | null = null): string {
  const ligne = (libelle: string, valeur: string | null) =>
    valeur
      ? `<tr><td style="padding:5px 0;color:#7588a8;font-size:14px;width:110px;vertical-align:top">${libelle}</td><td style="padding:5px 0;color:#1C4587;font-size:15px;vertical-align:top">${echapper(valeur).replace(/\r?\n/g, "<br>")}</td></tr>`
      : "";
  const visio = b.modalite === "visio";
  const quand = b.slot_key ? dateLongue(b.slot_key) : b.slot_label;
  return emailLayout(`
    <h1 style="font-size:22px;font-weight:700;margin:0 0 10px;color:#1C4587">Nouvelle réservation</h1>
    <p style="font-size:15px;color:#5a6a8a;margin:0 0 24px">${echapper(b.notaire_nom || "Maître")}, un rendez-vous a été réservé avec vous.</p>
    <table role="presentation" style="margin:0 auto 26px;background:#f0f4ff;border-radius:12px;padding:16px 22px;text-align:left;border-collapse:separate">
      ${ligne("Créneau", quand ? quand.charAt(0).toUpperCase() + quand.slice(1) : null)}
      ${ligne("Modalité", visio ? "Visioconférence" : "Au cabinet")}
      ${ligne("Client", b.client_nom)}
      ${ligne("Téléphone", b.client_phone)}
      ${ligne("E-mail", b.client_email)}
      ${ligne("Dossier", b.dossier)}
      ${ligne("Référence", b.id.slice(0, 8).toUpperCase())}
    </table>
    ${visio
      ? `${emailButton(lienVisio(b), "Rejoindre la visioconférence")}
         <p style="font-size:13px;color:#7588a8;margin:14px 0 0">La salle ouvre ${OUVERTURE_SALLE_MIN} minutes avant l'heure prévue. Aucun logiciel à installer.</p>`
      : ""}
    <p style="font-size:14px;color:#5a6a8a;margin:24px 0 0">
      Retrouvez ce rendez-vous dans votre
      <a href="${SITE}/espace-notaire" style="color:#4980E6;font-weight:600;text-decoration:none">espace notaire</a>.
    </p>
    ${lienAgenda
      ? `<p style="font-size:14px;color:#5a6a8a;margin:12px 0 0">
      <a href="${lienAgenda}" style="color:#4980E6;font-weight:600;text-decoration:none">Afficher mes rendez-vous dans mon agenda</a>
      (Outlook, Google, Apple), à relier une seule fois.
    </p>`
      : ""}
  `);
}
