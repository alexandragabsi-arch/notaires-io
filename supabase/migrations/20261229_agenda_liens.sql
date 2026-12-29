-- Lien d'abonnement privé de chaque notaire : ses rendez-vous Notaires.io dans
-- l'agenda de son ordinateur (Outlook, Google Agenda, Apple).
-- Le jeton donne accès au nom des clients : aucune politique, seul le serveur
-- lit la table. Pour révoquer un lien, supprimer la ligne (un nouveau jeton est
-- créé à la demande suivante).
-- Migration purement additive.
create table if not exists public.agenda_liens (
  notaire_id text primary key,
  jeton uuid not null unique default gen_random_uuid(),
  cree_le timestamptz not null default now()
);
alter table public.agenda_liens enable row level security;
revoke all on public.agenda_liens from anon, authenticated;
