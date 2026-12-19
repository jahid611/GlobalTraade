# Chantier « revue complète » — plan exhaustif

Source : relecture complète de Globly (5 relectures, décembre 2026). Chaque ligne doit être traitée
(corrigée, ou explicitement justifiée comme « non fait, parce que… » dans le compte rendu du chantier).

## Décisions de l'utilisateur
- Menu : le menu principal garde Marketplace, Carte, Tableau de bord, Messages. Prospection (Radar/CRM),
  Project Hub, Mon secteur, Partenaires vont dans un menu « Plus » (rien n'est supprimé).
- Globi : mise en cache + quotas journaliers Pro 60, Business 120 (anonyme 8, gratuit 25 inchangés).
- Publication : commits LOCAUX uniquement. Rien n'est poussé, aucune fonction Supabase déployée, aucun SQL
  appliqué en base : les changements de base vont dans des fichiers `supabase/migrations_revue/NN_nom.sql`
  (idempotents, commentés en français), appliqués plus tard avec l'accord de l'utilisateur.
- Légal : pas encore de société. Éditeur « Globly, société en cours d'immatriculation », contact
  contact@globly.fr ; SIREN, adresse, capital : « en cours d'immatriculation » ; directeur de publication :
  « à compléter ». Ne rien inventer.

## Règles pour tous
- Interface en français d'abord, traduite dans les 6 langues (fr, en, es, it, pt, de). Jamais de `<select>`
  natif (utiliser Dropdown / SearchableSelect de src/components/PickerKit.tsx).
- Ne jamais lire ni modifier les fichiers .env*. Ne pas pousser, ne pas déployer, ne pas appliquer de SQL.
- Ne pas casser l'affichage téléphone / tablette.
- Avant de finir : `npx tsc --noEmit -p tsconfig.app.json`, `npx vitest run`, `npm run build` passent.

---

## A. Légal et RGPD
1. Mentions légales : fausse société « Globly Inc. SAS, RCS 123 456 789, 123 Avenue des Affaires »
   (src/i18n.ts ~2445 et traductions) → remplacer selon la décision ci-dessus.
2. Hébergeur faux (AWS) → vrais prestataires : Cloudflare (site), Supabase (base, fichiers, fonctions),
   Stripe (paiement), Resend (e-mails), Google Gemini et Anthropic Claude (Globi), Sentry (erreurs) ;
   transferts hors UE et garanties (clauses contractuelles types).
3. Confidentialité + FAQ : « chiffrement de bout en bout » faux (un extrait du message part par e-mail,
   notify-message) → texte honnête (chiffré en transit et au repos).
4. Politique de confidentialité : bases légales, durées de conservation, droits (accès, rectification,
   effacement, portabilité, opposition), droit de réclamation CNIL, contact.
5. Suppression de compte en libre-service (Réglages) : fonction serveur qui supprime le compte, ses données
   et ses fichiers (images, pièce d'identité), avec confirmation forte.
6. Export des données en libre-service (Réglages) : fichier JSON de toutes les données du membre.
7. Pièces d'identité : règle de conservation + purge (ex. supprimée X jours après décision), documentée.
8. CGU : cohérentes avec le reste (prix 29/59, quotas, Globi, absence de garantie sur les estimations).
9. Page /partenaire : logos Bpifrance, BNP, Crédit Agricole présentés comme « Partenaires » sans accord connu
   → reformuler (« organismes utiles », « banques et réseaux d'accompagnement ») ou retirer les logos.

## B. Paiements et sécurité de la base
1. HAUT : reconcile-stripe/index.ts ~168 + _shared/fulfill.ts ~372 : `alreadyApplied` pour un abonnement ne
   compare que plan_type ; une ancienne session Pro rejouée la nuit annule l'abonnement Business en cours
   et laisse Pro gratuit (idem après annulation/remboursement). → marquer les sessions traitées par le
   webhook (même clé que reconcile), ne jamais rejouer un abonnement dont l'ID n'est plus actif chez Stripe,
   ne jamais annuler un abonnement plus récent.
2. stripe-webhook ~246 : échec d'écriture du marqueur d'idempotence → répond 200 « déjà traité » : événement
   perdu. → distinguer conflit (déjà traité) d'une vraie erreur (500 pour que Stripe réessaie).
3. Double abonnement : sur past_due le webhook remet free et efface stripe_subscription_id, la caisse laisse
   alors racheter. → garder l'ID tant que l'abonnement existe, bloquer un 2e abonnement.
4. Boosts qui ne s'additionnent pas (fulfill ~389) → prolonger depuis max(now, boosted_until).
5. Caisse : empêcher d'acheter un déblocage déjà possédé ou inutile (formule payante).
6. Cible d'un déblocage/boost non validée (create-checkout-session ~170) → vérifier UUID + existence avant
   de créer la session.
7. Remboursements et litiges (charge.refunded, charge.dispute.*) non gérés → retirer déblocage/boost.
8. Vue safe_profiles : expose is_admin, plan_type, apport, target_budget à tous → retirer ce qui n'est pas
   nécessaire au public (vérifier les usages côté client).
9. Quotas contournables en parallèle (enforce_contact_quota, enforce_publication_quota sans verrou) → verrou.
10. Annonces en pause encore lisibles via listings_secure → filtrer (sauf propriétaire / admin).
11. Verrou du code APE en prospection seulement côté client (profiles.ape_code modifiable) → contrôle serveur.
12. Migrations : pas de chaîne reproductible (~85 fichiers SQL à la main, init_new_project.sql dangereux à
    côté) → créer supabase/migrations_revue/ + README qui explique l'ordre, marquer clairement les fichiers
    dangereux / obsolètes, mettre à jour SCHEMA.md si possible.
13. Tests : ajouter des tests sur l'enchaînement des événements Stripe (webhook / reconcile / fulfill).
14. Lien KYC par e-mail : jeton porteur 14 j, valable pour une soumission ultérieure, secret de repli =
    clé service → lier le lien à la soumission (horodatage de dépôt), durée plus courte, secret dédié.
15. Pièce d'identité en pièce jointe envoyée à contact@globly.fr par défaut (kyc-alert) → ne plus joindre
    le document (lien signé uniquement), destinataire KYC_ALERT_TO.
16. Admin protégé par simple mot de passe (2FA retirée) → réactiver une double vérification pour les admins
    (au moins exiger aal2 pour is_admin) — ou documenter clairement si impossible sans l'utilisateur.

## C. Globi (IA)
1. Coût : seule la partie fixe est en cache ; ~20k jetons dynamiques non cachés par message → 2e point de
   cache, catalogue réduit, quotas Pro 60 / Business 120 (+ textes des formules et Globi mis à jour).
2. Injection par le texte des vendeurs (nom, description, raison de vente dans le prompt) → délimiter comme
   données non fiables ; filtrer e-mails, téléphones, URL en clair dans les réponses.
3. Quota qui laisse passer si globi_bump échoue (index.ts ~388) → refuser.
4. Quota anonyme basé sur x-forwarded-for → utiliser l'IP fiable fournie par la plateforme.
5. Fuite : la description (220 car.) de toutes les annonces va dans le prompt même pour un visiteur
   gratuit, alors que listings_secure la masque → respecter le même masquage.
6. Seules les 300 plus récentes / 60 montrées présentées comme « les plus pertinentes » → corriger le libellé
   et/ou mieux sélectionner (recherche par secteur/lieu mentionné).
7. match-digest utilise un ancien score (ignore secteurs exclus, apport…) → utiliser le moteur partagé.
8. Latence : pas de streaming, quota consommé même en cas d'échec, pas de délai max sur l'appel Claude →
   délai max, quota rendu en cas d'échec (ou consommé après succès).
9. Messages de quota seulement fr/en (CessionAssistant ~253) → 6 langues.
10. Historique localStorage non effacé à la déconnexion → l'effacer.
11. Tests de checkLinks, sanitizeTurns, masquage dans describeListing.
12. Question en suspens : garder Haiku en secours pour les gratuits ? → garder (coût négligeable), le noter.

## D. Santé technique, performance, référencement
1. CI rouge depuis 2 mois (pnpm-lock.yaml périmé, deux gestionnaires) → un seul gestionnaire (npm),
   ci.yml réparé.
2. Mise en ligne sans tests → deploy.yml dépend de la vérification (tests + types + build).
3. 5 tests de traduction en échec (mfa.state_on/off, 34 clés inline dont auth.code_*, contact.subject_*,
   msg.typing, dashboard.stat_*, *.demo_note, calc.help.less/more en en) → traduire ou retirer le code mort.
4. Sentry inerte (VITE_SENTRY_DSN absent de deploy.yml ; commentaire « Vercel ») → brancher la variable
   (secret GitHub à créer par l'utilisateur, le noter).
5. Paquet principal 1,44 Mo → charger à la demande Globi, la visite guidée, OnboardingGate, notifications,
   dictionnaires.
6. Stripe.js chargé sur toutes les pages (App.tsx ~66, <Elements> global) → seulement sur les pages de
   paiement.
7. CSP en Report-Only sans report-uri → CSP appliquée et testée (Stripe, Supabase, Google Fonts…).
8. `user-scalable=no` / `maximum-scale=1` dans index.html → retirer (zoom accessibilité).
9. /apercu-verre (GlassPreview) public en production → réservé au dev.
10. Code mort : HotToaster (react-hot-toast), TwoFactorSettings, BackButton, `"use client"` dans App.tsx,
    33 composants ui inutilisés, dépendances inutilisées (phosphor-react, @supabase/auth-ui-*,
    embla-carousel-autoplay, react-hot-toast, recharts, cmdk, vaul, react-day-picker, input-otp,
    react-resizable-panels, radix menubar/navigation-menu/context-menu), @base-ui/react (date-fns ^4 → cause
    du --legacy-peer-deps), restes Vercel/Docker/nginx/cloudbuild/supabase-selfhosted, nom de paquet
    « vite_react_shadcn_ts », scripts cap:* en pnpm. (Vérifier chaque usage avant de supprimer.)
11. 223 problèmes de lint dont 24 dépendances de hooks (risques de bugs) → corriger au moins les hooks.
12. Référencement : meta description, Open Graph, Twitter, canonical, JSON-LD, manifest ; titre par page ;
    robots.txt (bloquer /admin, /dashboard…) + sitemap.xml (pages + annonces) ; une vraie page par annonce
    `/annonce/:id` partageable (avec E) ; pré-rendu ou fonction Cloudflare qui injecte les meta d'une annonce.
13. Tests e2e/UI quasi absents → au moins des tests de composants sur les parcours clés si raisonnable.

## E. Marketplace, parcours et menu
1. Annonce en pause du vendeur : ouverte depuis le tableau de bord → « annonce introuvable »
   (Dashboard ~324, use-listings ~43, AppMap ~115).
2. Suggestions du tableau de bord sans filtre de statut (Dashboard ~108).
3. N+1 : chaque BusinessCard fait 2 requêtes (favori ~93, profil ~81) → charger en lot.
4. Pas de pagination / virtualisation sur la marketplace (Marketplace ~545) ; useListings select('*') sans
   ordre ni limite (coupure à 1000) → pagination / chargement progressif ordonné.
5. Messagerie : tout l'historique chargé dans l'ordre croissant (MessagingCore ~144) et rechargé à chaque
   événement temps réel (~70) → derniers messages d'abord, mise à jour incrémentale.
6. Cartes d'annonce inaccessibles au clavier → rôle, tabIndex, Entrée/Espace.
7. Le boost passe devant la pertinence en recherche intelligente (Marketplace ~186) → pertinence d'abord.
8. Tri « Meilleure rentabilité » inutile pour les gratuits (EBE masqué) → masquer ou expliquer.
9. Images jamais supprimées du stockage (suppression d'annonce, retrait d'une photo, échec d'insertion).
10. Quota de publication commun annonces + projets + recherches (free = 1) → déjà expliqué dans le message ;
    revoir si une recherche de repreneur doit compter (à justifier).
11. Contournement saveListing sans share_financials (schéma) → nettoyer si la colonne existe.
12. Radar : filtre département strict après pagination → pages vides.
13. Fiche d'annonce seulement dans le globe 3D (/app?listing=) → vraie page `/annonce/:id` légère, la carte
    de la marketplace y mène ; le globe reste disponible.
14. Pas d'état « sous offre » / « vendue » (vendue = suppression) → statuts sous offre / vendue visibles.
15. Menu « Plus » (décision utilisateur) ; parcours « Je vends » / « Je reprends » mis en avant à l'accueil.
16. Recherche du repreneur dispersée (projet enregistré, formulaire intelligent, filtres, recherches,
    suggestions qui ne classent que les 10 plus récentes) → unifier sur le moteur matching.ts.
17. Favoris codés 3 fois (BusinessCard, BusinessModal, FavoriteHeart) → un seul hook.
18. Textes en dur en français dans les services, « Data Room (NDA) » → traduits.
19. Composants énormes (Globe, ListingForm, BusinessModal, Profile) et TypeScript non strict → découper ce
    que l'on touche ; strict laissé pour plus tard (à justifier).

## F. E-mails et administration
1. notify-message : rejouable par l'expéditeur pour inonder le destinataire → marquer « notifié », limiter.
2. send-prospect-email : envoyé depuis l'adresse de Globly, STOP part chez l'expéditeur, pas de liste
   d'opposition globale ni List-Unsubscribe, même domaine que les e-mails transactionnels → liste
   d'opposition globale + lien de désinscription + sous-domaine/expéditeur séparé (documenter le DNS à faire).
3. Demandes de mise en relation supprimables et recréables → e-mails en boucle → limiter.
4. Formulaire de contact anonyme sans limite → limite par IP / délai.
5. List-Unsubscribe sans List-Unsubscribe-Post (one-click RFC 8058) ; adresse postale dans les e-mails de
   prospection.
6. Seule la KYC alerte le fondateur → alerter aussi signalements, messages de contact, vérifications.
7. Signalements seulement sur les annonces, supprimables par l'admin → signaler membres / messages / projets,
   archiver au lieu de supprimer.
8. notify-decision ne réessaie que 48 h, échecs silencieux → alerte admin.
9. current_user_is_admin / protect_profile_privileges définis plusieurs fois → une seule version de référence.
10. call_edge_function avec l'URL du projet en dur → paramètre.
