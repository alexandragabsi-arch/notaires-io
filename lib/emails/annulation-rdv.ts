// E-mails d'annulation d'un rendez-vous, au client et au notaire.

import { emailButton, emailLayout, SITE } from "@/lib/email";
import { dateLongue, echapper } from "@/lib/emails/confirmation-rdv";

export type AuteurAnnulation = "client" | "notaire" | null;

const titre = (t: string) => `<h1 style="font-size:22px;font-weight:700;margin:0 0 18px;color:#1C4587">${t}</h1>`;
const paragraphe = (t: string) =>
  `<p style="font-size:15px;color:#3d4a66;margin:0 0 18px;text-align:justify;line-height:1.5">${t}</p>`;

export function sujetAnnulationClient(slotKey: string): string {
  return `Votre rendez-vous du ${dateLongue(slotKey)} est annulé`;
}

export function emailAnnulationClient(o: { slotKey: string; notaireNom: string; par: AuteurAnnulation }): string {
  const quand = dateLongue(o.slotKey);
  const notaire = echapper(o.notaireNom);
  return emailLayout(`
    ${titre("Votre rendez-vous est annulé")}
    ${paragraphe("Bonjour,")}
    ${paragraphe(
      o.par === "notaire"
        ? `${notaire} a annulé votre rendez-vous du <strong>${quand}</strong>. Vous pouvez choisir un autre créneau en ligne.`
        : `Votre rendez-vous du <strong>${quand}</strong> avec ${notaire} est annulé. Le notaire en est informé, vous n'avez rien d'autre à faire.`,
    )}
    <div style="margin:0 0 8px">${emailButton(`${SITE}/annuaire`, "Prendre un nouveau rendez-vous")}</div>
  `);
}

export function sujetAnnulationNotaire(slotKey: string): string {
  return `[Notaires.io] Rendez-vous annulé — ${dateLongue(slotKey)}`;
}

export function emailAnnulationNotaire(o: {
  slotKey: string;
  clientNom: string | null;
  dossier: string | null;
  par: AuteurAnnulation;
}): string {
  const quand = dateLongue(o.slotKey);
  const ligne = (libelle: string, valeur: string | null) =>
    valeur
      ? `<tr><td style="padding:5px 0;color:#7588a8;font-size:14px;width:110px;vertical-align:top">${libelle}</td><td style="padding:5px 0;color:#1C4587;font-size:15px;vertical-align:top">${echapper(valeur).replace(/\r?\n/g, "<br>")}</td></tr>`
      : "";
  return emailLayout(`
    ${titre(
      o.par === "notaire" ? "Votre annulation est enregistrée" : o.par === "client" ? "Rendez-vous annulé par le client" : "Rendez-vous annulé",
    )}
    <table role="presentation" style="margin:0 auto 24px;background:#f0f4ff;border-radius:12px;padding:16px 22px;text-align:left;border-collapse:separate">
      ${ligne("Créneau", quand.charAt(0).toUpperCase() + quand.slice(1))}
      ${ligne("Client", o.clientNom)}
      ${ligne("Dossier", o.dossier)}
    </table>
    ${paragraphe(`Le créneau est de nouveau disponible à la réservation. Votre agenda est à jour dans votre <a href="${SITE}/espace-notaire" style="color:#4980E6;font-weight:600;text-decoration:none">espace notaire</a>.`)}
  `);
}
