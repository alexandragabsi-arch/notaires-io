import { NextResponse } from "next/server";
import { supabaseAdmin } from "@/lib/notaire-email-serveur";
import { jetonAgenda } from "@/lib/agenda";

// Lien d'agenda du notaire connecté, pour son espace.
export async function POST(req: Request) {
  const bearer = req.headers.get("authorization")?.replace(/^Bearer\s+/i, "");
  const { notaireId } = (await req.json().catch(() => ({}))) as { notaireId?: unknown };
  if (!bearer) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  if (typeof notaireId !== "string") return NextResponse.json({ error: "Fiche introuvable." }, { status: 400 });

  const db = supabaseAdmin();
  const { data: u } = await db.auth.getUser(bearer);
  if (!u.user) return NextResponse.json({ error: "Connexion requise." }, { status: 401 });
  const { data: fiche } = await db.from("notaire_profiles").select("user_id").eq("id", notaireId).maybeSingle();
  if (!fiche || fiche.user_id !== u.user.id) return NextResponse.json({ error: "Accès refusé." }, { status: 403 });

  const jeton = await jetonAgenda(db, notaireId);
  if (!jeton) return NextResponse.json({ error: "Lien indisponible, réessayez." }, { status: 503 });
  return NextResponse.json({ url: `/agenda?t=${jeton}` });
}
