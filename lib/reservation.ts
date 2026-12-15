// Enregistrement d'un rendez-vous : partagé par le site (/api/booking) et le
// serveur MCP (/api/mcp). Écrit la réservation, puis prévient le client, le
// notaire et les autres participants par e-mail. Les contrôles d'entrée (créneau ISO à venir, modalité,
// limites) restent à la charge de l'appelant.

import type { SupabaseClient } from "@supabase/supabase-js";
import { isoCreneau } from "@/lib/creneau";
import { COLONNES_NOTIFICATION, notifierReservation, type ReservationANotifier } from "@/lib/notifications-reservation";

export interface Participant {
  civilite: string;
  prenom: string;
  nom: string;
  email: string;
  telephone: string;
  role: string;
  dateNaissance?: string;
  adresse?: string;
}

export interface StoredDocument {
  id: string;
  label: string;
  fileName: string;
  path?: string;
}

export interface BookingPayload {
  notaireId: string;
  notaireNom: string;
  slotKey: string;
  slotLabel: string;
  dossier: string;
  modalite: "visio" | "cabinet";
  participants: Participant[];
  documents?: StoredDocument[];
  userId?: string | null;
  smsReminder?: boolean;
  /** Canal de la réservation. Omis : « inconnu », comme les écritures directes de l'app. */
  source?: "site" | "mcp" | "app";
}

export type ResultatReservation =
  | { ok: true; bookingId: string }
  | { ok: false; code: "slot_taken" | "erreur"; message: string };

export async function enregistrerReservation(
  supabase: SupabaseClient,
  { notaireId, notaireNom, slotKey, slotLabel, dossier, modalite, participants, documents, userId, smsReminder, source }: BookingPayload,
): Promise<ResultatReservation> {
  const client = participants[0];
  const clientNom = `${client.civilite} ${client.prenom} ${client.nom.toUpperCase()}`.trim();

  // ── Sauvegarde Supabase ──────────────────────────────────────────────────────
  const { data, error } = await supabase.from("bookings").insert({
    notaire_id: notaireId,
    notaire_nom: notaireNom,
    slot_key: isoCreneau(new Date(slotKey)),
    slot_label: slotLabel,
    dossier,
    modalite,
    mode: modalite,
    participants,
    documents: Array.isArray(documents) ? documents : [],
    client_nom: clientNom,
    client_email: client.email || null,
    // Rappel SMS : envoyé par le serveur de l'app (Twilio), comme pour les RDV pris dans l'app.
    client_phone: client.telephone?.trim() || null,
    sms_reminder: !!smsReminder && !!client.telephone?.trim(),
    user_id: userId || null,
    source: source ?? "inconnu",
    status: "confirmed",
    // À envoyer : rempli par notifierReservation, sinon repris par le cron.
    notif_client_le: null,
    notif_notaire_le: null,
  }).select(COLONNES_NOTIFICATION).single();

  // 23505 = index bookings_creneau_unique : le créneau vient d'être pris,
  // depuis le site ou depuis l'app.
  if (error?.code === "23505") {
    return { ok: false, code: "slot_taken", message: "Ce créneau vient d'être réservé. Choisissez-en un autre." };
  }
  if (error) {
    console.error("Booking insert error:", error);
    return { ok: false, code: "erreur", message: "Erreur de réservation" };
  }

  const bookingId = (data as unknown as ReservationANotifier).id;

  // ── E-mails client, notaire et participants ──────────────────────────────────
  // Un envoi refusé ne fait pas échouer la réservation : le cron réessaiera.
  try {
    await notifierReservation(supabase, data as unknown as ReservationANotifier);
  } catch (e) {
    console.error(`[notifications] Réservation ${bookingId} : ${(e as Error).message}`);
  }

  return { ok: true, bookingId };
}
