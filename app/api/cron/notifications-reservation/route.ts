import { NextRequest, NextResponse } from "next/server";
import crypto from "node:crypto";
import { supabaseAdmin } from "@/lib/notaire-email-serveur";
import { COLONNES_NOTIFICATION, notifierReservation, type ReservationANotifier } from "@/lib/notifications-reservation";

// Toutes les 5 minutes : prévient le client et le notaire des rendez-vous dont
// l'e-mail n'est pas parti. Cas principal : l'app iOS, qui écrit directement en
// base. Cas de secours : un envoi refusé au moment de la réservation sur le site.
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
  const { data, error } = await db
    .from("bookings")
    .select(COLONNES_NOTIFICATION)
    .eq("status", "confirmed")
    .or("notif_client_le.is.null,notif_notaire_le.is.null")
    .lt("created_at", new Date(debut - DELAI_MS).toISOString())
    // slot_key est un instant ISO UTC : l'ordre du texte est celui du temps.
    .gt("slot_key", new Date(debut).toISOString())
    // Les plus récentes d'abord : un ancien envoi en échec ne bloque pas les autres.
    .order("created_at", { ascending: false })
    .limit(PAR_PASSAGE);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const bilan = { traitees: 0, echecs: 0 };
  for (const b of (data ?? []) as ReservationANotifier[]) {
    if (Date.now() - debut > BUDGET_MS) break;
    if (Number.isNaN(Date.parse(b.slot_key))) continue;
    try {
      const r = await notifierReservation(db, b);
      if (r.client && r.notaire) bilan.traitees++;
      else bilan.echecs++;
    } catch (e) {
      bilan.echecs++;
      console.error(`[notifications] Réservation ${b.id} : ${(e as Error).message}`);
    }
    await new Promise((fin) => setTimeout(fin, PAUSE_MS));
  }
  return NextResponse.json(bilan);
}
