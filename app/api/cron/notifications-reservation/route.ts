import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { supabaseAdmin } from "@/lib/notaire-email-serveur";
import { COLONNES_NOTIFICATION, notifierReservation, type ReservationANotifier } from "@/lib/notifications-reservation";
import { COLONNES_ANNULATION, notifierAnnulation, type AnnulationANotifier } from "@/lib/notifications-annulation";

// Toutes les 5 minutes : prévient le client et le notaire des rendez-vous dont
// l'e-mail n'est pas parti. Cas principal : l'app iOS, qui écrit directement en
// base, pour réserver comme pour annuler. Cas de secours : un envoi refusé au moment de l'action sur le site.
export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 120;

const PAR_PASSAGE = 20;
const BUDGET_MS = 90_000; // marge sous maxDuration
// Le site envoie ses e-mails juste après l'enregistrement : on lui laisse le temps.
const DELAI_MS = 2 * 60_000;
// Resend limite le nombre d'envois par seconde.
const PAUSE_MS = 1200;

function bearerValide(header: string | null, secret: string): boolean {
  if (!header) return false;
  const attendu = Buffer.from(`Bearer ${secret}`);
  const recu = Buffer.from(header);
  if (attendu.length !== recu.length) return false;
  return crypto.timingSafeEqual(attendu, recu);
}

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: "Cron non configuré" }, { status: 503 });
  if (!bearerValide(req.headers.get("authorization"), secret)) {
    return NextResponse.json({ error: "Non autorisé" }, { status: 401 });
  }

  const db = supabaseAdmin();
  const debut = Date.now();
  // Les annulations d'abord : un notaire qui attend un client absent est le pire cas.
  // Pas de délai : la clé d'idempotence évite le doublon avec l'envoi du site.
  const annulations = await db
    .from("bookings")
    .select(COLONNES_ANNULATION)
    .eq("status", "cancelled")
    .or("annul_notif_client_le.is.null,annul_notif_notaire_le.is.null")
    // slot_key est un instant ISO UTC : l'ordre du texte est celui du temps.
    .gt("slot_key", new Date(debut).toISOString())
    .order("created_at", { ascending: false })
    .limit(PAR_PASSAGE);
  const reservations = await db
    .from("bookings")
    .select(COLONNES_NOTIFICATION)
    .eq("status", "confirmed")
    .or("notif_client_le.is.null,notif_notaire_le.is.null")
    .lt("created_at", new Date(debut - DELAI_MS).toISOString())
    .gt("slot_key", new Date(debut).toISOString())
    // Les plus récentes d'abord : un ancien envoi en échec ne bloque pas les autres.
    .order("created_at", { ascending: false })
    .limit(PAR_PASSAGE);

  const bilan = { reservations: 0, annulations: 0, echecs: 0 };
  async function traiter<T extends ReservationANotifier>(
    lignes: T[],
    type: "reservations" | "annulations",
    notifier: (b: T) => Promise<{ client: boolean; notaire: boolean }>,
  ) {
    for (const b of lignes) {
      if (Date.now() - debut > BUDGET_MS) return;
      if (Number.isNaN(Date.parse(b.slot_key))) continue;
      try {
        const r = await notifier(b);
        if (r.client && r.notaire) bilan[type]++;
        else bilan.echecs++;
      } catch (e) {
        bilan.echecs++;
        console.error(`[notifications] ${type} ${b.id} : ${(e as Error).message}`);
      }
      await new Promise((fin) => setTimeout(fin, PAUSE_MS));
    }
  }
  await traiter((annulations.data ?? []) as unknown as AnnulationANotifier[], "annulations", (b) => notifierAnnulation(db, b));
  await traiter((reservations.data ?? []) as unknown as ReservationANotifier[], "reservations", (b) => notifierReservation(db, b));

  // Une lecture en échec n'empêche pas l'autre, mais doit rester visible.
  const erreur = annulations.error ?? reservations.error;
  if (erreur) {
    console.error(`[notifications] Lecture impossible : ${erreur.message}`);
    return NextResponse.json({ error: erreur.message, ...bilan }, { status: 500 });
  }
  return NextResponse.json(bilan);
}
