// Point d'entrée « serveur » du moteur de correspondance.
//
// La fonction Supabase `globi-chat` (l'IA Globi) doit calculer les
// correspondances EXACTEMENT comme le site. Plutôt que de réécrire les règles
// sur Deno, ce fichier est empaqueté tel quel par esbuild (script
// `npm run build:globi-match`) dans supabase/functions/globi-chat/match.bundle.js.
// Il ne doit donc rien importer qui touche au navigateur (React, i18n, DOM).
export { matchListing, hasCriteria, type MatchResult, type CriterionResult } from '../matching';
export { parseBuyerProject, toBuyerCriteria, projectCompleteness, zoneLabels, budgetLabel, revenueLabel } from '../buyerProject';
export { INDUSTRIES } from '../industries';
// Base de connaissances écrite à la main (fiches sur la cession) et sa recherche :
// l'IA ne lit que les fiches proches de la question posée.
export { KNOWLEDGE } from '@/components/assistant/engine/knowledge';
export { searchKnowledge } from '@/components/assistant/engine/search';
export { INDUSTRIES_FR } from '@/components/assistant/engine/industriesFr';
