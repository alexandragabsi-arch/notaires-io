-- 1) (appliqué) fonction mon_profil_notaire() : renvoie la fiche du compte connecté.
-- 2) À appliquer APRÈS déploiement du code qui l'utilise : les comptes connectés ne lisent plus
--    email / stripe_customer_id des autres notaires.
create or replace function public.mon_profil_notaire()
returns setof public.notaire_profiles language sql stable security definer set search_path = public
as $$ select * from public.notaire_profiles where user_id = auth.uid() $$;
revoke all on function public.mon_profil_notaire() from public, anon;
grant execute on function public.mon_profil_notaire() to authenticated;

REVOKE SELECT ON public.notaire_profiles FROM authenticated;
GRANT SELECT (id, name, initials, color, city, office_name, address, phone, role, specialties, languages, bio, photo, created_at, sub_specialties, user_id, remind_eve, remind_2h, crpcen, slots, booking_url, subscription_status, subscription_renewal_at, website, slot_matrix, offre, rappel_j7_at, rappel_j1_at, verifie, disponibilites, google_place_id, transports) ON public.notaire_profiles TO authenticated;
