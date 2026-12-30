import { supabaseAdmin } from "@/lib/notaire-email-serveur";
import { calendrierIcs, JETON_RE, type RdvAgenda } from "@/lib/agenda";
import { validerDisponibilites } from "@/lib/disponibilites";

// Flux lu par l'agenda du notaire (Outlook, Google, Apple), sans connexion :
// le jeton de l'adresse fait foi. Un RDV annulé disparaît du flux, donc de l'agenda.

export const dynamic = "force-dynamic";

const JOURS_PASSES = 90;

export async function GET(_req: Request, { params }: { params: Promise<{ jeton: string }> }) {
  const jeton = (await params).jeton.replace(/\.ics$/i, "");
  if (!JETON_RE.test(jeton)) return new Response("Lien invalide", { status: 404 });

  const db = supabaseAdmin();
  const lien = await db.from("agenda_liens").select("notaire_id").eq("jeton", jeton).maybeSingle();
  // En cas de panne, surtout pas un calendrier vide : l'agenda effacerait les RDV.
  if (lien.error) return new Response("Indisponible", { status: 503 });
  if (!lien.data) return new Response("Lien invalide", { status: 404 });
  const notaireId = lien.data.notaire_id as string;

  const depuis = new Date(Date.now() - JOURS_PASSES * 86_400_000).toISOString();
  const [rdvs, fiche] = await Promise.all([
    db
      .from("bookings")
      .select("id, slot_key, modalite, client_nom, client_phone")
      .eq("notaire_id", notaireId)
      .eq("status", "confirmed")
      .gte("slot_key", depuis)
      .order("slot_key", { ascending: false })
      .limit(1000),
    db.from("notaire_profiles").select("disponibilites").eq("id", notaireId).maybeSingle(),
  ]);
  if (rdvs.error) return new Response("Indisponible", { status: 503 });

  const duree = validerDisponibilites(fiche.data?.disponibilites)?.duree ?? 30;
  return new Response(calendrierIcs(rdvs.data as RdvAgenda[], duree), {
    headers: {
      "Content-Type": "text/calendar; charset=utf-8",
      "Content-Disposition": 'inline; filename="notaires-io.ics"',
      "Cache-Control": "private, no-store",
      "X-Robots-Tag": "noindex",
    },
  });
}
