-- Appliquée en production le 30/11/2026.
-- La clé anonyme (publique) ne doit plus lire l'e-mail ni l'identifiant Stripe des notaires.
-- anon avait SELECT sur toute la table : on le retire, puis on le redonne colonne par colonne
-- (sauf email et stripe_customer_id). Toute nouvelle colonne publique devra être ajoutée ici.
REVOKE SELECT ON public.notaire_profiles FROM anon;
GRANT SELECT (id, name, initials, color, city, office_name, address, phone, role, specialties, languages, bio, photo, created_at, sub_specialties, user_id, remind_eve, remind_2h, crpcen, slots, booking_url, subscription_status, subscription_renewal_at, website, slot_matrix, offre, rappel_j7_at, rappel_j1_at, verifie, disponibilites, google_place_id, transports) ON public.notaire_profiles TO anon;
