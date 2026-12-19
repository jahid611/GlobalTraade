-- IA Globi : quota de messages par jour.
--
-- La fonction `globi-chat` compte chaque message envoyé à l'IA, par membre
-- (clé « u:<id> ») ou par visiteur non connecté (clé « ip:<empreinte> »).
-- Seule la fonction (clé de service) lit et écrit cette table : la RLS est
-- active sans aucune règle, donc la clé publique n'y a pas accès.

create table if not exists public.globi_usage (
  key   text not null,
  day   date not null default (now() at time zone 'Europe/Paris')::date,
  count integer not null default 0,
  primary key (key, day)
);

alter table public.globi_usage enable row level security;

-- Compte un message et dit s'il reste dans la limite du jour (atomique).
create or replace function public.globi_bump(p_key text, p_limit integer)
returns boolean
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer;
  v_day date := (now() at time zone 'Europe/Paris')::date;
begin
  insert into public.globi_usage (key, day, count)
  values (p_key, v_day, 1)
  on conflict (key, day) do update set count = public.globi_usage.count + 1
  returning count into v_count;
  return v_count <= p_limit;
end;
$$;

revoke all on function public.globi_bump(text, integer) from public, anon, authenticated;

-- Ménage : on ne garde que 30 jours de compteurs.
delete from public.globi_usage where day < (now() at time zone 'Europe/Paris')::date - 30;
