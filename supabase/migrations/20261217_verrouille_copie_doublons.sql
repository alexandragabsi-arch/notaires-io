-- Copie de sauvegarde des fiches en double (09/12/2026) : elle était lisible
-- avec la clé publique. Sans politique, seul le serveur y accède désormais.
alter table public.notaire_profiles_doublons_20261209 enable row level security;
