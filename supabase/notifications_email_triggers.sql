-- Mails d'activité envoyés automatiquement par la base (Resend, via les
-- fonctions notify-message et notify-event).
--
-- 1. Préférence du membre : profiles.email_notifications (vrai par défaut).
-- 2. Un appel HTTP asynchrone (pg_net) après chaque événement : l'écriture du
--    membre n'attend jamais l'envoi, et une panne d'envoi ne la bloque pas.

alter table public.profiles
  add column if not exists email_notifications boolean not null default true;

comment on column public.profiles.email_notifications is
  'Mails d''activité (messages, offres, mises en relation, accès) : faux = aucun envoi.';

-- Appel d'une fonction Edge avec la clé de service rangée dans le coffre.
create or replace function public.call_edge_function(fn text, body jsonb)
returns void
language plpgsql
security definer
set search_path = public, extensions
as $$
begin
  perform net.http_post(
    url := 'https://uspqseorjkaqxcmliamg.supabase.co/functions/v1/' || fn,
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'Authorization', 'Bearer ' || public.secret('service_role_key')),
    body := body,
    timeout_milliseconds := 15000
  );
exception when others then
  raise warning '[call_edge_function] % : %', fn, sqlerrm;
end;
$$;

revoke all on function public.call_edge_function(text, jsonb) from public, anon, authenticated;

-- Messages et offres (pas les messages « system » du suivi des tâches).
create or replace function public.trg_email_new_message()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if coalesce(new.type, '') <> 'system' then
    perform public.call_edge_function('notify-message', jsonb_build_object('message_id', new.id));
  end if;
  return null;
end;
$$;

drop trigger if exists trg_email_new_message on public.messages;
create trigger trg_email_new_message
  after insert on public.messages
  for each row execute function public.trg_email_new_message();

-- Mises en relation : demande reçue, demande acceptée.
create or replace function public.trg_email_connection()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'INSERT' and new.status = 'pending' then
    perform public.call_edge_function('notify-event', jsonb_build_object('kind', 'connection_request', 'id', new.id));
  elsif tg_op = 'UPDATE' and new.status = 'accepted' and old.status is distinct from 'accepted' then
    perform public.call_edge_function('notify-event', jsonb_build_object('kind', 'connection_accepted', 'id', new.id));
  end if;
  return null;
end;
$$;

drop trigger if exists trg_email_connection on public.connections;
create trigger trg_email_connection
  after insert or update of status on public.connections
  for each row execute function public.trg_email_connection();

-- Accord de confidentialité signé : le vendeur est prévenu.
create or replace function public.trg_email_nda()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.status = 'signed' and (tg_op = 'INSERT' or old.status is distinct from 'signed') then
    perform public.call_edge_function('notify-event', jsonb_build_object('kind', 'nda_signed', 'id', new.id));
  end if;
  return null;
end;
$$;

drop trigger if exists trg_email_nda on public.ndas;
create trigger trg_email_nda
  after insert or update of status on public.ndas
  for each row execute function public.trg_email_nda();

-- Demande d'accès à un projet : le porteur du projet est prévenu.
create or replace function public.trg_email_project_access()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  perform public.call_edge_function('notify-event', jsonb_build_object('kind', 'project_access_request', 'id', new.id));
  return null;
end;
$$;

drop trigger if exists trg_email_project_access on public.project_access_requests;
create trigger trg_email_project_access
  after insert on public.project_access_requests
  for each row execute function public.trg_email_project_access();

revoke all on function public.trg_email_new_message() from public, anon, authenticated;
revoke all on function public.trg_email_connection() from public, anon, authenticated;
revoke all on function public.trg_email_nda() from public, anon, authenticated;
revoke all on function public.trg_email_project_access() from public, anon, authenticated;
