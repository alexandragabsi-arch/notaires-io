// E-mails d'une nouvelle réservation : client, notaire, autres participants.
//
// Appelé par le site et le MCP juste après l'enregistrement, et par le cron
// notifications-reservation pour tout ce qui n'est pas parti : rendez-vous pris
// dans l'app iOS (écriture directe en base) ou envoi refusé la première fois.
//
// Anti-doublon : bookings.notif_client_le / notif_notaire_le, plus une clé
// d'idempotence Resend si deux passages se chevauchent.

import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmail } from "@/lib/email";
import { emailDuNotaire } from "@/lib/email-notaire";
import { jetonAgenda, lienPageAgenda } from "@/lib/agenda";
import { adresseAffichee, adresseCompleteBAN } from "@/lib/adresse";
import { dateLongue, emailConfirmationClient } from "@/lib/emails/confirmation-rdv";
import { emailNouvelleReservation, sujetNouvelleReservation } from "@/lib/emails/nouvelle-reservation-notaire";
import {
  emailConfirmationParticipant,
  envoyerAuxParticipants,
  participantsAPrevenir,
  sujetConfirmationParticipant,
} from "@/lib/emails/rdv-participant";
import type { Participant } from "@/lib/reservation";

export const COLONNES_NOTIFICATION =
  "id, notaire_id, notaire_nom, slot_key, slot_label, dossier, modalite, client_nom, client_email, client_phone, participants, user_id, source, notif_client_le, notif_notaire_le";

export interface ReservationANotifier {
  id: string;
  notaire_id: string | null;
  notaire_nom: string | null;
  slot_key: string;
  slot_label: string | null;
  dossier: string | null;
  modalite: string | null;
  client_nom: string | null;
  client_email: string | null;
  client_phone: string | null;
  participants: Participant[] | null;
  user_id: string | null;
  source: string | null;
  notif_client_le: string | null;
  notif_notaire_le: string | null;
}

/**
 * La saisie est-elle digne de confiance ? Oui si elle vient du serveur, ou d'un
 * compte dont l'adresse confirmée est celle du rendez-vous. Sinon n'importe qui
 * pourrait, avec la clé publique, faire envoyer son texte à l'adresse de son choix.
 */
export async function saisieVerifiee(db: SupabaseClient, b: ReservationANotifier): Promise<boolean> {
  if (b.source === "site" || b.source === "mcp") return true;
  if (!b.user_id || !b.client_email) return false;
  const { data } = await db.auth.admin.getUserById(b.user_id);
  const u = data?.user;
  return !!u?.email_confirmed_at && u.email?.toLowerCase() === b.client_email.trim().toLowerCase();
}

export async function marquer(
  db: SupabaseClient,
  id: string,
  colonne: "notif_client_le" | "notif_notaire_le" | "annul_notif_client_le" | "annul_notif_notaire_le",
) {
  const { error } = await db.from("bookings").update({ [colonne]: new Date().toISOString() }).eq("id", id);
  if (error) console.error(`[notifications] ${colonne} non enregistré pour ${id} : ${error.message}`);
}

/** Envoie ce qui manque. Un échec laisse la colonne à null : le cron réessaiera. */
export async function notifierReservation(
  db: SupabaseClient,
  b: ReservationANotifier,
): Promise<{ client: boolean; notaire: boolean }> {
  const bilan = { client: !!b.notif_client_le, notaire: !!b.notif_notaire_le };
  const modalite = b.modalite === "cabinet" ? "cabinet" : "visio";
  const { data: fiche } = b.notaire_id
    ? await db.from("notaire_profiles").select("name, address, city, office_name").eq("id", b.notaire_id).maybeSingle()
    : { data: null };
  const verifiee = await saisieVerifiee(db, b);
  // Saisie non vérifiée : aucun texte libre ne part vers le client.
  const notaireNom = (verifiee ? b.notaire_nom : (fiche?.name as string | undefined)) || "votre notaire";

  // Le client d'abord, sans que son échec n'empêche de prévenir le notaire.
  if (!bilan.client) {
    const participants = verifiee && Array.isArray(b.participants) ? b.participants : [];
    const etude = (fiche?.office_name as string | null) ?? null;
    const adresse = fiche?.address
      ? adresseAffichee(
          await adresseCompleteBAN(fiche.address as string, (fiche.city as string | null) ?? ""),
          fiche.city as string | null,
        ) ?? null
      : null;
    const dossier = verifiee ? b.dossier ?? "" : "";

    // Sans adresse e-mail, il n'y a rien à envoyer au client.
    bilan.client = !b.client_email || await sendEmail(
      b.client_email,
      `Votre rendez-vous du ${dateLongue(b.slot_key)} avec ${notaireNom} est confirmé`,
      emailConfirmationClient({
        bookingId: b.id,
        // L'app ne remplit pas toujours les participants : « Bonjour, » suffit.
        client: participants[0] ?? { civilite: "", prenom: "", nom: "", role: "" },
        notaireNom,
        etude,
        adresse,
        slotKey: b.slot_key,
        modalite,
        dossier,
        participants,
      }),
      { idempotencyKey: `reservation-${b.id}-client` },
    );
    if (bilan.client) {
      await marquer(db, b.id, "notif_client_le");
      const rdv = {
        bookingId: b.id, slotKey: b.slot_key, modalite, notaireNom, dossier,
        clientNom: verifiee ? b.client_nom : null, etude, adresse,
      };
      await envoyerAuxParticipants(
        participantsAPrevenir(participants, b.client_email),
        sujetConfirmationParticipant(rdv),
        (p) => emailConfirmationParticipant(p, rdv),
      );
    }
  }

  if (!bilan.notaire) {
    const emailNotaire = b.notaire_id ? await emailDuNotaire(db, b.notaire_id) : null;
    const destinataire = emailNotaire || "contact@notaires.io";
    // Lien personnel : uniquement dans un e-mail adressé au notaire lui-même.
    const jeton = b.notaire_id && emailNotaire ? await jetonAgenda(db, b.notaire_id) : null;
    const html = emailNouvelleReservation(b, jeton ? lienPageAgenda(jeton) : null);
    bilan.notaire = await sendEmail(destinataire, sujetNouvelleReservation(b), html, {
      idempotencyKey: `reservation-${b.id}-notaire`,
    });
    if (bilan.notaire) await marquer(db, b.id, "notif_notaire_le");
  }
  return bilan;
}
