// Contenu commun aux ébauches de la visite de bienvenue (après le questionnaire
// d'inscription). Chaque direction de motion design raconte ces mêmes étapes,
// choisies selon le profil donné à l'inscription.

export type AccountType = 'repreneur' | 'cedant' | 'investisseur' | 'conseil';

export const ACCOUNT_LABELS: Record<AccountType, string> = {
  repreneur: 'Repreneur',
  cedant: 'Cédant',
  investisseur: 'Investisseur',
  conseil: 'Conseil',
};

export interface TourFeature {
  id: string;
  /** Adresse de la fonctionnalité dans le site. */
  route: string;
  /** Nom court affiché (2 à 3 mots). */
  title: string;
  /** Promesse en une phrase. */
  pitch: string;
  /**
   * Explication concrète : comment s'en servir, 2 phrases max. La visite ouvre
   * la vraie page de l'étape : le texte décrit ce que le membre a sous les yeux.
   */
  how: string;
  /** Illustration (dossier public/). */
  art: string;
  /** Couleur d'accent de l'étape. */
  accent: string;
  /** Profils pour qui l'étape est pertinente, dans l'ordre du récit. */
  for: AccountType[];
}

export const INDIGO = '#5955e8';
export const INDIGO_LIGHT = '#a5a2ff';
export const GOLD = '#f5b400';
export const MINT = '#34d399';

export const TOUR_FEATURES: TourFeature[] = [
  {
    id: 'annonce',
    route: '/dashboard',
    title: 'Votre annonce',
    pitch: 'Publiez votre entreprise en quelques minutes, Globi vous guide à chaque champ.',
    how: 'Dans « Mes annonces » : votre annonce, ses vues, contacts et accords signés, et le bouton qui ouvre le formulaire guidé.',
    art: '/parcours/accueil-boutique.webp',
    accent: GOLD,
    for: ['cedant'],
  },
  {
    id: 'marketplace',
    route: '/marketplace',
    title: 'La Marketplace',
    pitch: 'Toutes les entreprises à reprendre, avec leurs vrais chiffres.',
    how: 'Choisissez secteurs, régions et budget dans cette recherche : les annonces qui correspondent s\'affichent dessous. Ouvrez-en une pour voir prix, chiffre d\'affaires et résultat.',
    art: '/parcours/accueil-boutique.webp',
    accent: INDIGO,
    for: ['repreneur', 'investisseur', 'conseil'],
  },
  {
    id: 'carte',
    route: '/app',
    title: 'La Carte 3D',
    pitch: 'Chaque point du globe est une affaire à reprendre près de chez vous.',
    how: 'Le globe se tourne vers l\'Europe. Faites-le tourner à votre tour, zoomez sur une région et touchez un repère pour ouvrir l\'annonce.',
    art: '/parcours/accueil-carte.webp',
    accent: INDIGO_LIGHT,
    for: ['repreneur', 'investisseur'],
  },
  {
    id: 'suggestions',
    route: '/dashboard',
    title: 'Vos suggestions',
    pitch: 'Les affaires qui collent à votre projet arrivent toutes seules.',
    how: 'Les annonces triées selon vos critères, chacune avec sa note de correspondance. Un cœur la range dans « Mes favoris ».',
    art: '/parcours/globi-liste.webp',
    accent: MINT,
    for: ['repreneur', 'investisseur'],
  },
  {
    id: 'confidentialite',
    // la visite montre l'accord sur une annonce de démonstration ; pour essayer, on part des vraies annonces
    route: '/marketplace',
    title: 'Accord et Data Room',
    pitch: 'Vos documents ne s\'ouvrent qu\'aux acheteurs qui ont signé l\'accord de confidentialité.',
    how: 'L\'accord se signe en ligne en un clic. Ensuite, bilans et documents se partagent dans une salle protégée.',
    art: '/parcours/accueil-cle.webp',
    accent: GOLD,
    for: ['cedant', 'repreneur', 'investisseur', 'conseil'],
  },
  {
    id: 'financement',
    route: '/marketplace',
    title: 'Le simulateur',
    pitch: 'Voyez votre plan de financement et vos mensualités avant de vous engager.',
    how: 'Dans chaque annonce, réglez apport, prêt bancaire et crédit vendeur : le montage se calcule en direct.',
    art: '/parcours/tirelire.webp',
    accent: MINT,
    for: ['repreneur', 'investisseur'],
  },
  {
    id: 'messagerie',
    route: '/messages',
    title: 'La Messagerie',
    pitch: 'Écrivez au vendeur ou à l\'acheteur en direct : sans intermédiaire, sans commission.',
    how: '« Contacter », sur chaque annonce, ouvre une conversation privée. Une notification vous prévient dès qu\'on vous répond.',
    art: '/parcours/main-ouverte.webp',
    accent: INDIGO,
    for: ['cedant', 'repreneur', 'investisseur', 'conseil'],
  },
  {
    id: 'radar',
    route: '/radar',
    title: 'La Prospection',
    pitch: 'Repérez des entreprises qui ne sont pas encore à vendre et suivez vos contacts.',
    how: 'Un métier, un lieu : les entreprises trouvées reçoivent un score de cession. Ajoutez les meilleures à votre CRM pour les suivre.',

    art: '/parcours/globi-loupe.webp',
    accent: INDIGO_LIGHT,
    for: ['repreneur', 'conseil'],
  },
  {
    id: 'projets',
    route: '/projects',
    title: 'Projets à financer',
    pitch: 'Investissez ou soutenez des projets d\'entrepreneurs.',
    how: 'Chaque projet dit ce qui lui manque : argent, associés, conseils. « Je cherche un projet à soutenir » les liste, puis contactez le porteur par message.',
    art: '/parcours/accueil-projet.webp',
    accent: MINT,
    for: ['investisseur'],
  },
  {
    id: 'parcours',
    route: '/dashboard',
    title: 'Globi vous accompagne',
    pitch: 'Votre assistant répond à vos questions et suit chaque étape de la cession.',
    how: 'Touchez Globi en bas à gauche : il explique les termes techniques et vous montre où vous en êtes.',
    art: '/mascot/globi-ia.webp',
    accent: INDIGO,
    for: ['cedant', 'repreneur', 'investisseur', 'conseil'],
  },
];

/** Les étapes de la visite pour un profil, dans l'ordre du récit. */
export function featuresFor(type: AccountType): TourFeature[] {
  return TOUR_FEATURES.filter((f) => f.for.includes(type));
}

/** Contrat commun des trois ébauches. */
export interface WelcomeTourProps {
  accountType: AccountType;
  firstName: string;
  /** Fin ou « Passer » : ferme la visite. route = fonctionnalité choisie pour finir, s'il y en a une. */
  onFinish: (route?: string) => void;
}
