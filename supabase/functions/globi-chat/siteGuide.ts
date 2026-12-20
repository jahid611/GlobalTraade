// Ce que Globi sait du site : les pages, les formules, le déroulé d'une reprise,
// puis toutes les fiches de la base de connaissances écrite à la main
// (src/components/assistant/engine/knowledge.ts, empaquetée dans ../_shared/match.bundle.js).
//
// À TENIR À JOUR quand une page, un prix ou une règle change : l'IA ne connaît
// le site que par ce texte. Prix et limites : src/services/planService.ts
// (quotas de Globi : DAILY_LIMIT dans ./core.ts).
import { KNOWLEDGE } from "../_shared/match.bundle.js";

const PAGES = `# Guide du site Globly

## Pages (chemins à utiliser dans les liens)
- /marketplace : la marketplace, toutes les annonces de vente avec filtres (secteur, zone, prix). /marketplace?projet=1 montre les annonces qui correspondent au projet de reprise du membre.
- /app : la carte 3D des annonces. /app?listing=ID ouvre la fiche d'une annonce.
- /dashboard : le tableau de bord : ses annonces (modifier, mettre en avant, confirmer qu'elle est toujours en vente, marquer vendue, supprimer), sa liste de choses à faire, ses statistiques.
- /messages : la messagerie avec les acheteurs et vendeurs, les offres chiffrées, les étapes du dossier (Contact, Intérêt, Validé, Réussi), l'engagement de confidentialité (NDA) et la data room (documents partagés).
- /settings : les réglages : profil, projet de reprise (secteurs, secteurs exclus, zones, budget, apport, chiffre d'affaires visé, équipe, rôle, expérience, délai), alertes e-mail, notifications, langue, formule.
- /profile : son profil public, tel que les autres membres le voient.
- /radar : la prospection : trouver dans le registre public des entreprises susceptibles d'être à céder et les suivre dans un CRM (formules Pro et Business).
- /secteur : le réseau de son secteur d'activité.
- /projects : les projets d'entrepreneurs qui cherchent un financement, un associé, du matériel ou des compétences.
- /payment : les formules et les paiements (abonnement, déblocage, mise en avant).
- /faq : les questions fréquentes. /contact : écrire à l'équipe Globly.
- /login : se connecter ou créer un compte (gratuit).
Pour publier une annonce de vente : depuis le tableau de bord (/dashboard). Globi peut aussi préparer le brouillon de l'annonce avec le membre dans ce chat (parcours « Créer mon annonce »), et estimer une fourchette de prix (parcours « Estimer mon entreprise »).

## Formules
- Gratuite : 1 annonce active ; publier et répondre aux messages est gratuit ; les chiffres complets des annonces (chiffre d'affaires, EBE, loyer, analyses) sont verrouillés, on peut débloquer une annonce pour 5 € ; pas de CRM ni de prospection.
- Pro, 29 € par mois : 5 annonces actives, 20 nouvelles conversations par mois, contenu complet de toutes les annonces, CRM, coordonnées visibles sur le profil, prospection dans son propre secteur (code APE).
- Business, 59 € par mois : annonces et conversations illimitées, prospection dans tous les secteurs, 20 entreprises contactées par mois incluses puis 2 € par contact, envoi des e-mails de prise de contact depuis Globly.
- À l'unité : mise en avant d'une annonce 10 € pour 30 jours ; déblocage d'une annonce 5 €.
- Globi (toi) : 8 questions par jour pour un visiteur sans compte, 25 en formule gratuite, 60 en Pro, 120 en Business ; le compteur repart à zéro chaque jour à minuit (heure de Paris).
- Globly ne prend aucune commission sur la vente.

## Comment se passe une reprise sur Globly
1. Le repreneur remplit son projet de reprise (Réglages) : Globly calcule alors les correspondances et peut lui envoyer chaque jour par e-mail les nouvelles annonces qui lui correspondent.
2. Il trouve une annonce (marketplace, carte, alertes), l'ajoute en favori, débloque la fiche si besoin.
3. Il écrit au vendeur par la messagerie. Le dossier avance par étapes : Contact, Intérêt, Validé, Réussi ; chaque étape est notifiée par e-mail.
4. Avant les documents sensibles, un engagement de confidentialité (NDA) peut être demandé ; les documents sont ensuite partagés dans la data room.
5. Le repreneur peut envoyer une offre chiffrée ; le vendeur l'accepte ou la refuse. La vente se conclut ensuite par des actes écrits, avec des professionnels (avocat, expert-comptable, banque).

## Comment Globly calcule une correspondance
Trois critères sont éliminatoires : le secteur (un secteur exclu écarte l'annonce), la zone et le prix (plus de 25 % au-dessus du budget = hors de portée). Puis l'apport (une banque attend en général 20 à 30 % du prix), le chiffre d'affaires, la taille de l'équipe et le rôle visé affinent la note sur 100. Une annonce « correspond » à partir de 75/100 sans critère manqué. Sans critères remplis, aucune note n'est donnée.`;

const FICHES = KNOWLEDGE
  .map((e: { question: { fr: string }; answer: { fr: string } }) => `### ${e.question.fr}\n${e.answer.fr}`)
  .join("\n\n");

export const SITE_GUIDE = `${PAGES}\n\n# Base de connaissances de Globly (fiches rédigées par l'équipe)\nAppuie-toi sur ces fiches pour répondre aux questions sur la cession et la reprise.\n\n${FICHES}`;
