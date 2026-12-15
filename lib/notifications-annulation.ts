// E-mails d'annulation : client, notaire, autres participants.
//
// Appelé par /api/rdv/annuler juste après l'annulation, et par le cron
// notifications-reservation pour les annulations faites dans l'app iOS (écriture
// directe en base) ou les envois refusés. Même anti-doublon que la réservation.

import type { SupabaseClient } from "@supabase/supabase-js";
import { sendEmail } from "@/lib/email";
import { emailDuNotaire } from "@/lib/email-notaire";
import {
  emailAnnulationClient,
  emailAnnulationNotaire,
  sujetAnnulationClient,
  sujetAnnulationNotaire,
  type AuteurAnnulation,
} from "@/lib/emails/annulation-rdv";
import {
  emailAnnulationParticipant,
  envoyerAuxParticipants,
  participantsAPrevenir,
  sujetAnnulationParticipant,
} from "@/lib/emails/rdv-participant";
import { COLONNES_NOTIFICATION, marquer, saisieVerifiee, type ReservationANotifier } from "@/lib/notifications-reservation";

export const COLONNES_ANNULATION =
  `${COLONNES_NOTIFICATION}, annul_notif_client_le, annul_notif_notaire_le, annule_par` as const;

export interface AnnulationANotifier extends ReservationANotifier {
  annul_notif_client_le: string | null;
  annul_notif_notaire_le: string | null;
  annule_par: AuteurAnnulation;
}

/** Envoie ce qui manque. Un échec laisse la colonne à null : le cron réessaiera. */
export async function notifierAnnulation(
  db: SupabaseClient,
  b: AnnulationANotifier,
): Promise<{ client: boolean; notaire: boolean }> {
  const bilan = { client: !!b.annul_notif_client_le, notaire: !!b.annul_notif_notaire_le };

  // Le notaire d'abord : c'est lui qui risque d'attendre un client absent.
  if (!bilan.notaire) {
    const destinataire = (b.notaire_id && (await emailDuNotaire(db, b.notaire_id))) || "contact@notaires.io";
    bilan.notaire = await sendEmail(
      destinataire,
      sujetAnnulationNotaire(b.slot_key),
      emailAnnulationNotaire({ slotKey: b.slot_key, clientNom: b.client_nom, dossier: b.dossier, par: b.annule_par }),
      { idempotencyKey: `annulation-${b.id}-notaire` },
    );
    if (bilan.notaire) await marquer(db, b.id, "annul_notif_notaire_le");
  }

  if (!bilan.client) {
    const verifiee = await saisieVerifiee(db, b);
    let notaireNom = b.notaire_nom;
    // Saisie non vérifiée : aucun texte libre ne part vers le client.
    if (!verifiee) {
      const { data: fiche } = b.notaire_id
        ? await db.from("notaire_profiles").select("name").eq("id", b.notaire_id).maybeSingle()
        : { data: null };
      notaireNom = (fiche?.name as string | undefined) ?? null;
    }
    const nom = notaireNom || "votre notaire";
    bilan.client = !b.client_email || await sendEmail(
      b.client_email,
      sujetAnnulationClient(b.slot_key),
      emailAnnulationClient({ slotKey: b.slot_key, notaireNom: nom, par: b.annule_par }),
      { idempotencyKey: `annulation-${b.id}-client` },
    );
    if (bilan.client) {
      await marquer(db, b.id, "annul_notif_client_le");
      const rdv = {
        bookingId: b.id, slotKey: b.slot_key, modalite: b.modalite, notaireNom: nom,
        dossier: b.dossier, clientNom: b.client_nom,
      };
      await envoyerAuxParticipants(
        verifiee ? participantsAPrevenir(b.participants, b.client_email) : [],
        sujetAnnulationParticipant(rdv),
        (p) => emailAnnulationParticipant(p, rdv),
      );
    }
  }
  return bilan;
}
