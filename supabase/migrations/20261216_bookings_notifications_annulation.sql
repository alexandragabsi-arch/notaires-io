-- Suivi des e-mails envoyés à l'annulation d'un rendez-vous (client et notaire).
--
-- Même principe que 20261215_bookings_notifications.sql : l'app iOS annule en
-- changeant directement `status`, sans passer par /api/rdv/annuler, donc sans
-- e-mail. Le cron notifications-reservation envoie ce qui est à null.
--
-- `default now()` : les annulations passées sont considérées comme notifiées.
--
-- À exécuter AVANT de déployer le code, qui écrit dans ces colonnes.

alter table public.bookings
  add column if not exists annul_notif_client_le  timestamptz default now(),
  add column if not exists annul_notif_notaire_le timestamptz default now(),
  add column if not exists annule_par text;

comment on column public.bookings.annul_notif_client_le is
  'Envoi de l''avis d''annulation au client. null = à envoyer par le cron notifications-reservation (si status = cancelled).';
comment on column public.bookings.annul_notif_notaire_le is
  'Envoi de l''avis d''annulation au notaire. null = à envoyer par le cron notifications-reservation (si status = cancelled).';
comment on column public.bookings.annule_par is 'Auteur de l''annulation : client | notaire. null = inconnu.';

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
    if cote_client then
      new.annul_notif_client_le  := now();
      new.annul_notif_notaire_le := now();
      new.annule_par := null;
    end if;
  elsif cote_client then
    -- Ni le client ni le notaire ne modifient ces champs depuis le navigateur ou l'app.
    new.source                 := old.source;
    new.notif_client_le        := old.notif_client_le;
    new.notif_notaire_le       := old.notif_notaire_le;
    new.annul_notif_client_le  := old.annul_notif_client_le;
    new.annul_notif_notaire_le := old.annul_notif_notaire_le;
    new.annule_par             := old.annule_par;

    -- Annulation directe. On ne prévient que ceux qui avaient été avisés du
    -- rendez-vous : annulé dans la minute, il n'a encore été annoncé à personne.
    -- `bookings_normaliser` passe avant (ordre alphabétique) : statut déjà normalisé.
    if new.status = 'cancelled' and old.status is distinct from 'cancelled' then
      if old.notif_client_le is not null then
        new.annul_notif_client_le := null;
      end if;
      if old.notif_notaire_le is not null then
        new.annul_notif_notaire_le := null;
      end if;
      new.annule_par := case
        when exists (select 1 from notaire_profiles p
                     where p.id = old.notaire_id and p.user_id = auth.uid()) then 'notaire'
        else 'client'
      end;
    end if;
  end if;
  return new;
end;
$$;

revoke all on function public.bookings_notifications() from public, anon, authenticated;

create index if not exists bookings_annulations_a_envoyer_idx
  on public.bookings (created_at)
  where status = 'cancelled' and (annul_notif_client_le is null or annul_notif_notaire_le is null);
