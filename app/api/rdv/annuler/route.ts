import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";
import { limiter, ipDe } from "@/lib/rate-limit";
import { jetonValide } from "@/lib/lien-rdv";
import { COLONNES_ANNULATION, notifierAnnulation, type AnnulationANotifier } from "@/lib/notifications-annulation";

// Annulation d'un rendez-vous par le client, depuis :
//   - le lien signé de l'e-mail de confirmation (/rdv/<id>?t=…) : { id, t } ;
//   - son espace client connecté : { id } + en-tête Authorization: Bearer <jeton Supabase>.
// Le RDV passe en « cancelled » (le créneau redevient libre, sur le site comme
// dans l'app) ; le client, le notaire et les autres participants sont prévenus par e-mail.

function admin() {
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!);
}

export async function POST(req: NextRequest) {
  const limite = limiter(`rdv-annuler:${ipDe(req)}`, 10, 60_000);
  if (!limite.autorise) {
    return NextResponse.json({ error: "Trop de demandes. Réessayez dans un instant." }, { status: 429 });
  }

  const { id, t } = (await req.json().catch(() => ({}))) as { id?: string; t?: string };
  if (!id || !/^[0-9a-f-]{36}$/i.test(id)) {
    return NextResponse.json({ error: "Rendez-vous introuvable." }, { status: 400 });
  }

  const db = admin();
  const { data: b } = await db
    .from("bookings")
    .select("id, status, slot_key, client_email, user_id")
    .eq("id", id)
    .maybeSingle();
  if (!b) return NextResponse.json({ error: "Rendez-vous introuvable." }, { status: 404 });

  // Autorisation : lien signé, ou compte connecté propriétaire du RDV.
  let autorise = jetonValide(id, t);
  if (!autorise) {
    const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
    if (bearer) {
      const { data: u } = await db.auth.getUser(bearer);
      const email = u.user?.email?.toLowerCase();
      autorise =
        !!u.user &&
        (b.user_id === u.user.id || (!!email && email === (b.client_email ?? "").toLowerCase()));
    }
  }
  if (!autorise) return NextResponse.json({ error: "Lien invalide ou expiré." }, { status: 403 });

  if (b.status === "cancelled") return NextResponse.json({ success: true, dejaAnnule: true });
  if (b.slot_key && Date.parse(b.slot_key) <= Date.now()) {
    return NextResponse.json({ error: "Ce rendez-vous est déjà passé." }, { status: 409 });
  }

  const { data: annule, error } = await db
    .from("bookings")
    // null = e-mails à envoyer, par notifierAnnulation ou, à défaut, par le cron.
    .update({ status: "cancelled", annule_par: "client", annul_notif_client_le: null, annul_notif_notaire_le: null })
    .eq("id", id)
    .select(COLONNES_ANNULATION)
    .single();
  if (error) {
    console.error("[rdv/annuler]", error);
    return NextResponse.json({ error: "L'annulation n'a pas pu être enregistrée." }, { status: 500 });
  }

  // Un envoi refusé n'annule pas l'annulation : le cron réessaiera.
  try {
    await notifierAnnulation(db, annule as unknown as AnnulationANotifier);
  } catch (e) {
    console.error(`[notifications] Annulation ${id} : ${(e as Error).message}`);
  }

  return NextResponse.json({ success: true });
}
