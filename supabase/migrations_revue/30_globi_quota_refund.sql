-- Globi (IA) : rendre la question du jour quand l'IA n'a pas pu répondre.
--
-- La fonction `globi-chat` compte une question AVANT d'appeler l'IA (globi_bump,
-- atomique : deux onglets ne peuvent pas dépasser la limite ensemble). Si
-- aucun modèle ne répond (panne, délai dépassé), elle appelle globi_refund
-- pour rendre cette question : le membre ne perd rien sur un échec.
--
-- Sans ce fichier, globi-chat fonctionne quand même (l'erreur de globi_refund
-- est seulement notée dans les journaux) ; la question reste alors comptée.
--
-- Rejouable sans risque (create or replace). Rien n'est supprimé.
-- Prérequis : supabase/globi_ai.sql (table globi_usage, fonction globi_bump).

create or replace function public.globi_refund(p_key text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.globi_usage
     set count = greatest(count - 1, 0)
   where key = p_key
     and day = (now() at time zone 'Europe/Paris')::date;
end;
$$;

-- Seule la clé de service (la fonction globi-chat) peut l'appeler.
revoke all on function public.globi_refund(text) from public, anon, authenticated;
