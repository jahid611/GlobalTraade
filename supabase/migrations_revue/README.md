# Migrations de la revue complète (décembre 2026)

Ce dossier contient **toutes** les modifications de base de données du chantier
« revue complète » (`docs/chantier-revue/PLAN.md`). Rien n'y est appliqué
automatiquement : chaque fichier est relu puis collé à la main dans l'éditeur SQL
de Supabase (ou la page Supabase d'Orbit), **avec l'accord de l'utilisateur**.

## Règles

- Un fichier = un sujet, nommé `NN_nom_court.sql`.
- **Ordre d'application : numéro croissant** (10, 11, … 59). Un fichier plus
  loin dans l'ordre peut redéfinir une fonction ou une vue d'un fichier précédent :
  il doit alors en reprendre les garanties (voir les avertissements en tête de
  chaque fichier).
- Chaque fichier est **idempotent** (rejouable sans effet de bord) et, autant que
  possible, dans une seule transaction (`BEGIN; … COMMIT;`) : en cas d'erreur,
  rien n'est appliqué.
- Chaque fichier commence par un en-tête en français : ce qui était faux, ce qui
  change, ce qu'il faut vérifier après.
- Après application : régénérer `supabase/SCHEMA.md` depuis la base (c'est la
  photographie de référence de l'état réel).

## Plages de numéros

| Numéros | Sujet | Point du plan |
|---|---|---|
| 10–19 | Légal, RGPD, e-mails, administration | A, F |
| 20–29 | Paiements et sécurité de la base | B |
| 30–39 | Globi (IA) | C |
| 50–59 | Marketplace, parcours | E |

## Fichiers 20–29 (paiements et sécurité)

| Fichier | Point | Effet |
|---|---|---|
| `20_safe_profiles_minimal.sql` | B8 | La vue publique des profils ne montre plus `is_admin` ni la formule d'autrui ; apport et budget réservés aux membres connectés. |
| `21_quotas_verrou.sql` | B9 | Verrou par membre dans les quotas de messagerie et de publication (plus de dépassement par requêtes parallèles). |
| `22_annonces_en_pause.sql` | B10 | Annonces en pause invisibles du public, sur la table comme sur la vue `listings_secure`. |
| `23_code_ape_serveur.sql` | B11 | Verrou du code APE de prospection tenu par la base (profil + CRM). |

Côté fonctions (à déployer avec ces fichiers, voir `STRIPE_SETUP.md`) :
`stripe-webhook`, `reconcile-stripe`, `create-checkout-session`. Elles n'exigent
**aucune** migration : la table `stripe_events` existante suffit (nouveaux
marqueurs `sess_…` et `revoke_…`).

Points d'attention :
- `21` doit être appliqué **après** `_claude_sec_quotas.sql` (jamais l'inverse).
- `22` retire **toutes** les règles de lecture de `listings` avant de poser la
  sienne (les règles « tout le monde » s'additionnaient). Les noms retirés
  s'affichent en NOTICE.
- `23` va avec le relais `functions/api/recherche-entreprises.js` (Cloudflare),
  mis à jour dans le même chantier.

---

## Inventaire des anciens fichiers SQL (appliqués à la main avant décembre 2026)

Il n'existe pas de chaîne de migrations reproductible pour la base actuelle : elle
a été construite en collant ces fichiers un par un dans l'éditeur SQL. **Pour
connaître l'état réel, lire `supabase/SCHEMA.md`** (photographie de la base), pas
ces fichiers. Ils sont gardés pour l'historique ; aucun n'a été supprimé.

Légende :
- **⛔ dangereux** — le rejouer efface des données ou rouvre une faille. Marqué en
  tête du fichier.
- **obsolète** — déjà appliqué, remplacé par une version plus récente ; le rejouer
  est inutile, parfois nuisible (en tête du fichier quand c'est le cas).
- **référence** — définition encore en vigueur de ce qu'il crée (dernière version
  connue), à relire avant de redéfinir l'objet.

### Socle (avril–mai 2026, avant les fichiers `_claude_…`)

| Fichier | Statut | Note |
|---|---|---|
| `supabase/init_new_project.sql` | ⛔ dangereux | Commence par `DROP TABLE … CASCADE` : efface profils, annonces, messages. Crée aussi « Listings are viewable by everyone ». |
| `setup_database.sql` (racine) | ⛔ dangereux | Idem : `DROP TABLE … CASCADE`. |
| `supabase/auto_confirm_users.sql` | ⛔ dangereux | Confirme l'e-mail de tous les comptes en attente. |
| `supabase/force_auto_confirm_trigger.sql` | ⛔ dangereux | Confirme automatiquement chaque nouveau compte (outil local). |
| `supabase/final_security_rls.sql` | ⛔ dangereux | Profils et annonces lisibles par tous (`USING (true)`). |
| `supabase/fix_views_rls.sql` | ⛔ dangereux | Rouvre qui a vu quelle annonce / quel profil. |
| `supabase/fix_kyc_views_notifs.sql` | ⛔ dangereux | Rouvre `listing_views` ; safe_profiles périmée. |
| `supabase/fix_security_issues.sql` | ⛔ dangereux | safe_profiles périmée. |
| `supabase/favorites_ultimate_rls.sql` | ⛔ dangereux | Désactive la RLS des favoris pendant le script. |
| `supabase/add_admin_role.sql` | ⛔ dangereux | Donne le rôle admin à un compte. |
| `supabase/favorites_ultimate_fix.sql` | obsolète (supprime des lignes) | Dédoublonnage des favoris, déjà fait. |
| `supabase/add_target_criteria_to_profiles.sql` | obsolète (⛔ pour sa partie vue) | Colonnes encore en place ; la vue est périmée. |
| `setup_projects.sql` (racine) | obsolète | Création du Project Hub ; règles de lecture remplacées par `_claude_sec_durcissement_2.sql`. |
| `setup_vdr.sql` (racine) | obsolète | Data room et NDA ; règles remplacées par `_claude_sec_durcissement_3.sql`. |
| `supabase/add_connections.sql`, `add_contact_email.sql`, `add_elite_criteria.sql`, `add_new_listing_fields.sql` | obsolète | Colonnes/tables en place. `add_connections.sql` et `add_contact_email.sql` échouent au second passage (pas de `IF NOT EXISTS`). |
| `supabase/favorites_rls_full_fix.sql`, `favorites_rls_patch.sql`, `fix_favorites_rls.sql` | obsolète | Règles des favoris, plusieurs fois réécrites. |
| `supabase/fix_dd_tasks_rls.sql`, `fix_dd_tasks_rls_robust.sql`, `due_diligence_schema.sql` | obsolète / référence | Audit (due diligence) ; `_robust` est la dernière version des règles. |
| `supabase/fix_messages_rls.sql`, `fix_nda_rls.sql`, `fix_nda_status_constraint.sql`, `fix_vdr_rls_read.sql`, `fix_storage_rls.sql`, `setup_storage.sql`, `setup_rls.sql` | obsolète | Règles remplacées par les durcissements 2 et 3. `setup_rls.sql` échoue au second passage. |
| `supabase/migrate_matching_criteria.sql`, `optimize_performance.sql` | obsolète | Migration de données et index, déjà faits. |

### Fichiers `_claude_…` (juin–décembre 2026), dans l'ordre où ils ont été écrits

| Fichier | Statut | Note |
|---|---|---|
| `_claude_00_profile_columns.sql` | obsolète | Ajoute `plan` (renommé `plan_type` depuis). Ne pas rejouer. |
| `_claude_99_reports.sql` | référence | Table des signalements. |
| `_claude_seed_listings.sql` | ⛔ dangereux | Insère des annonces de démonstration. |
| `_claude_listings_complete.sql`, `_claude_profiles_onboarding.sql`, `_claude_prospects_mail_lang.sql` | référence | Colonnes (`ADD COLUMN IF NOT EXISTS`), sans risque. |
| `_claude_acheteurs.sql` | référence | Profils acheteurs, vue `buyer_badges`. |
| `_claude_freemium_search_ads.sql` | ⛔ dangereux | Rouvre la lecture des recherches et l'écriture des « initiations » de conversation. |
| `_claude_listing_lifecycle.sql` | référence | Cycle de vie des annonces (statuts active / pending_renewal / inactive). |
| `_claude_partenaires.sql` | obsolète | Tables supprimées par `_claude_cleanup_partenaires.sql`. |
| `_claude_place_projets.sql`, `_claude_ratings.sql` | référence | Projets (financement, accès), notation. |
| `_claude_premium_vendeur.sql`, `_claude_V2_TOUT_EN_UN.sql` | ⛔ dangereux | Recréent des déclencheurs supprimés (is_premium remis à faux). |
| `_claude_monetisation_v3.sql` | ⛔ dangereux | Rend gratuits les déblocages et contacts payants. |
| `_claude_fix_prospects_owner.sql`, `_claude_messages_offers.sql`, `_claude_messages_is_read.sql`, `_claude_ndas_revoked.sql`, `_claude_dd_deal_id.sql` | référence | Correctifs ponctuels, sans risque. |
| `_claude_cleanup_partenaires.sql` | obsolète | `DROP TABLE` déjà fait. |
| `_claude_listings_lock_columns.sql` | référence | Colonnes sensibles de `listings` retirées de la lecture directe. |
| `_claude_listings_secure_view.sql` | ⛔ dangereux | Première version de `listings_secure`. Référence : `migrations_revue/22`. |
| `_claude_rls_hardening.sql` | référence (sauf sa vue safe_profiles) | Ferme les `USING (true)` des profils, vues, relations. |
| `_claude_safe_profiles_buyer.sql`, `_claude_safe_profiles_identity.sql` | ⛔ dangereux | Versions périmées de safe_profiles. Référence : `migrations_revue/20`. |
| `_claude_stripe.sql` | référence | Colonnes Stripe du profil, table `stripe_events`. |
| `_claude_email_alerts.sql`, `_claude_prospection_paid.sql` | référence | Alertes e-mail ; contacts de prospection payés. |
| `_claude_sec_privileges.sql` | référence | Colonnes de privilège protégées (`protect_profile_privileges`, `is_trusted_writer`). |
| `_claude_crons.sql` | référence | Tâches planifiées (rappels, résumé, rattrapage Stripe). Adresse du projet écrite en dur. |
| `_claude_admin_decisions.sql`, `_claude_admin_tour.sql` | référence | Administration ; redéfinit `is_trusted_writer` (version en vigueur). |
| `_claude_avis_reponses.sql`, `_claude_crm.sql`, `_claude_messagerie.sql`, `_claude_pays.sql`, `_claude_projets_precisions.sql`, `_claude_recherches_apport.sql`, `_claude_secteurs.sql` | référence | Fonctionnalités d'octobre 2026. `_claude_recherches_apport.sql` porte la version en vigueur de `search_ads_secure`. |
| `_claude_sec_durcissement_2.sql` | référence | Fonctions `current_user_is_admin/is_paid/has_unlock`, vues masquantes. Ses vues safe_profiles et listings_secure sont reprises par `migrations_revue/20` et `22`. |
| `_claude_sec_quotas.sql` | obsolète après `21` | Quotas ; remplacé par `migrations_revue/21` (même règles + verrou). Ne pas le rejouer après le 21. |
| `_claude_sec_durcissement_3.sql`, `_claude_sec_durcissement_4.sql` | référence | NDA, data room, stockage, forfait de prospection. |
| `_claude_multi_pays_1.sql`, `_claude_multi_pays_2.sql`, `_claude_projet_reprise_3.sql` | référence | Pays, langue, critères de reprise. |
| `fix_vdr_upload_rls.sql`, `globi_ai.sql`, `notifications_email_triggers.sql`, `workflow_email_triggers.sql` | référence | Décembre 2026. |

### Tests SQL

`supabase/tests/` + `scripts/test-sql.sh` : rejouent des tentatives d'escalade de
privilège sur un Postgres local jetable (jamais sur la production).

`deno test -A --node-modules-dir=none supabase/tests/migrations_revue_b.test.ts` :
applique 20 à 23 (deux fois, pour l'idempotence) sur un Postgres 16 en mémoire
(PGlite) et rejoue les gestes d'un visiteur, d'un membre et d'un admin.

### Tests des paiements

`deno test supabase/functions/_shared/` : règles de la caisse et enchaînements
d'événements Stripe (webhook, rattrapage nocturne, remboursements, litiges) sur
une fausse base.
