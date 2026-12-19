-- Mails du workflow (fonction Edge notify-workflow).
--  1. Message « système » du workflow (tâche déplacée, checklist créée) : mail à l'autre personne.
--  2. Offre ou proposition de collaboration acceptée ou déclinée : mail à son auteur.
--  3. Dernière tâche terminée : mail « collaboration réussie » aux deux personnes.

-- 1. Nouveau message : les messages ordinaires partent par notify-message,
--    les messages « système » du workflow par notify-workflow.
create or replace function public.trg_email_new_message()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if coalesce(new.type, '') = 'system' then
    perform public.call_edge_function('notify-workflow', jsonb_build_object('kind', 'update', 'message_id', new.id));
  else
    perform public.call_edge_function('notify-message', jsonb_build_object('message_id', new.id));
  end if;
  return null;
end;
$function$;

-- 2. Réponse à une proposition.
create or replace function public.trg_email_message_decision()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if coalesce(old.metadata ->> 'status', 'pending') = 'pending'
     and coalesce(new.metadata ->> 'status', 'pending') in ('accepted', 'declined') then
    perform public.call_edge_function('notify-workflow', jsonb_build_object('kind', 'decision', 'message_id', new.id));
  end if;
  return null;
end;
$function$;

drop trigger if exists trg_email_message_decision on public.messages;
create trigger trg_email_message_decision
  after update of metadata on public.messages
  for each row execute function public.trg_email_message_decision();

-- 3. Toutes les tâches de la conversation sont terminées.
create or replace function public.trg_email_workflow_success()
returns trigger
language plpgsql
security definer
set search_path to 'public'
as $function$
begin
  if new.status = 'completed' and old.status is distinct from 'completed'
     and not exists (
       select 1 from public.due_diligence_tasks d
       where d.buyer_id = new.buyer_id and d.seller_id = new.seller_id
         and d.listing_id is not distinct from new.listing_id
         and d.project_id is not distinct from new.project_id
         and d.status <> 'completed'
     ) then
    perform public.call_edge_function('notify-workflow', jsonb_build_object('kind', 'success', 'task_id', new.id));
  end if;
  return null;
end;
$function$;

drop trigger if exists trg_email_workflow_success on public.due_diligence_tasks;
create trigger trg_email_workflow_success
  after update of status on public.due_diligence_tasks
  for each row execute function public.trg_email_workflow_success();
