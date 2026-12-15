-- Suivi des e-mails envoyés à chaque nouvelle réservation (client et notaire).
--
-- Constat du 15/12/2026 : l'app iOS insère directement dans `bookings`. Les
-- e-mails partaient du code du site (lib/reservation.ts), donc un rendez-vous
-- pris dans l'app ne prévenait ni le notaire ni le client.
--
-- null = e-mail à envoyer. Le site le remplit dès l'envoi ; le cron
-- /api/cron/notifications-reservation envoie tout ce qui est resté à null.
--
-- `default now()` (et non null) est voulu : les réservations existantes, et
-- celles que l'ancienne version du site crée avant le déploiement, sont
-- considérées comme déjà notifiées. Rien n'est renvoyé aux anciens clients.
--
-- À exécuter AVANT de déployer le code, qui écrit dans ces colonnes.

alter table public.bookings
  add column if not exists notif_client_le  timestamptz default now(),
  add column if not exists notif_notaire_le timestamptz default now();

comment on column public.bookings.notif_client_le is
  'Envoi de la confirmation au client. null = à envoyer par le cron notifications-reservation.';
comment on column public.bookings.notif_notaire_le is
  'Envoi de l''avis de réservation au notaire. null = à envoyer par le cron notifications-reservation.';

create or replace function public.bookings_notifications()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  cote_client boolean := coalesce(auth.jwt() ->> 'role', '') in ('anon', 'authenticated');
begin
  if tg_op = 'INSERT' then
    -- « site » et « mcp » sont réservés au serveur, qui contrôle la saisie :
    -- une écriture directe ne peut pas s'en réclamer.
    if cote_client and new.source is distinct from 'app' then
      new.source := 'inconnu';
    end if;
    -- Écriture directe (app iOS) : rien n'a encore été envoyé.
    if cote_client or new.source in ('app', 'inconnu') then
      new.notif_client_le  := null;
      new.notif_notaire_le := null;
    end if;
  elsif cote_client then
    -- Ni le client ni le notaire ne modifient ces champs depuis le navigateur ou l'app.
    new.source           := old.source;
    new.notif_client_le  := old.notif_client_le;
    new.notif_notaire_le := old.notif_notaire_le;
  end if;
  return new;
end;
$$;

revoke all on function public.bookings_notifications() from public, anon, authenticated;

drop trigger if exists bookings_notifications on public.bookings;
create trigger bookings_notifications
  before insert or update on public.bookings
  for each row execute function public.bookings_notifications();

create index if not exists bookings_notifications_a_envoyer_idx
  on public.bookings (created_at)
  where status = 'confirmed' and (notif_client_le is null or notif_notaire_le is null);
