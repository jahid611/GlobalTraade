// Aperçu de tous les emails Globly dans une grille, avant mise en place.
// Lancer : npx -y tsx scripts/email-preview.ts  → email-preview/index.html
import { mkdirSync, writeFileSync } from "node:fs";
import { renderEmail, renderText, type EmailContent } from "../supabase/functions/_shared/emailLayout.ts";

const SITE = "https://globly.fr";
const ASSETS = process.env.ASSETS || "http://localhost:8080";
const NOTIF = "Vous recevez ce mail car vous êtes membre de Globly.";
const manage = { footerNote: NOTIF, manageUrl: `${SITE}/settings#notifications`, manageLabel: "Choisir les emails que je reçois" };

type Item = { id: string; group: string; name: string; when: string; subject: string; target: string; content: EmailContent };

const items: Item[] = [
  // ───── Compte et sécurité (envoyés par Supabase) ─────
  {
    id: "signup", group: "Compte et sécurité", name: "Code de confirmation d'inscription",
    when: "Juste après la création du compte avec email et mot de passe.",
    subject: "Votre code Globly : 482 913",
    target: "Pas de bouton : la personne tape le code sur la page d'inscription restée ouverte.",
    content: {
      preheader: "Tapez ce code sur Globly pour activer votre compte. Il est valable 1 heure.",
      eyebrow: "Inscription", title: "Votre code de confirmation", mascot: "cle",
      greeting: "Bienvenue sur Globly,",
      blocks: [
        { type: "text", text: "Pour activer votre compte, tapez ce code à 6 chiffres sur la page d'inscription :" },
        { type: "code", code: "482913", hint: "Valable 1 heure", oneClick: { label: "valider mon compte en un clic, sans taper le code", url: `${SITE}/login?token_hash=…&type=signup` } },
        { type: "text", text: "Vous n'avez pas créé de compte ? Ignorez simplement ce message : rien ne sera activé." },
      ],
      reassurance: "Ne communiquez jamais ce code, même à quelqu'un qui se présente comme Globly.",
    },
  },
  {
    id: "reset", group: "Compte et sécurité", name: "Mot de passe oublié",
    when: "Quand la personne clique sur « Mot de passe oublié ».",
    subject: "Choisissez un nouveau mot de passe",
    target: "Ouvre directement le formulaire « nouveau mot de passe » sur globly.fr (aucune autre étape).",
    content: {
      preheader: "Un clic pour choisir un nouveau mot de passe. Le lien est valable 1 heure.",
      eyebrow: "Sécurité", title: "Choisissez un nouveau mot de passe", mascot: "reflexion",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [{ type: "text", text: "Vous avez demandé à changer votre mot de passe. Cliquez sur le bouton ci-dessous, puis tapez votre nouveau mot de passe." }],
      cta: { label: "Choisir mon nouveau mot de passe", url: `${SITE}/login?mode=reset&token_hash=pkce_8f3a…&type=recovery` },
      reassurance: "Ce lien est valable 1 heure. Si vous n'avez rien demandé, ignorez ce mail : votre mot de passe actuel reste valable.",
    },
  },
  {
    id: "email-change", group: "Compte et sécurité", name: "Changement d'adresse email",
    when: "Quand la personne change son adresse dans ses paramètres (envoyé à la nouvelle adresse).",
    subject: "Confirmez votre nouvelle adresse email",
    target: "Confirme l'adresse et ouvre ses paramètres, avec le message « Adresse mise à jour ».",
    content: {
      preheader: "Un clic pour confirmer votre nouvelle adresse sur Globly.",
      eyebrow: "Sécurité", title: "Confirmez votre nouvelle adresse", mascot: "guide",
      greeting: "Bonjour,",
      blocks: [
        { type: "text", text: "Vous avez demandé à utiliser cette adresse pour votre compte Globly :" },
        { type: "facts", rows: [{ label: "Nouvelle adresse", value: "jp.martin@orange.fr" }] },
      ],
      cta: { label: "Confirmer cette adresse", url: `${SITE}/settings?token_hash=…&type=email_change` },
      reassurance: "Vous n'êtes pas à l'origine de cette demande ? Ne cliquez pas et écrivez-nous depuis la page Contact.",
    },
  },

  // ───── Messagerie ─────
  {
    id: "message", group: "Messagerie et offres", name: "Nouveau message",
    when: "Un membre vous écrit (un seul mail tant que vous n'avez pas lu ses messages).",
    subject: "Caroline B. vous a écrit à propos de Boulangerie Salengro",
    target: "Ouvre directement cette conversation dans la messagerie.",
    content: {
      preheader: "« Bonjour, votre boulangerie m'intéresse beaucoup. Serait-il possible… »",
      eyebrow: "Messagerie", title: "Caroline vous a écrit", mascot: "bonjour",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "Vous avez reçu un message à propos de votre annonce **Boulangerie Salengro**." },
        { type: "quote", author: "Caroline B.", text: "Bonjour, votre boulangerie m'intéresse beaucoup. Serait-il possible d'en discuter par téléphone cette semaine ? Je suis disponible jeudi après-midi." },
      ],
      cta: { label: "Répondre à Caroline", url: `${SITE}/messages?c=056a6bc6_052354a8` },
      ...manage,
    },
  },
  {
    id: "offer", group: "Messagerie et offres", name: "Nouvelle offre de rachat",
    when: "Un repreneur fait une offre chiffrée (toujours envoyé).",
    subject: "Nouvelle offre de 185 000 € pour Boulangerie Salengro",
    target: "Ouvre la conversation, directement sur l'offre (accepter / refuser / répondre).",
    content: {
      preheader: "Caroline B. propose 185 000 € pour Boulangerie Salengro.",
      eyebrow: "Offre reçue", title: "Vous avez reçu une offre", mascot: "offre", tone: "success",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "**Caroline B.** a fait une offre pour votre annonce **Boulangerie Salengro**." },
        { type: "figure", label: "Montant proposé", value: "185 000 €", sub: "Prix affiché : 210 000 € · financé à 50 % par emprunt" },
        { type: "text", text: "Vous pouvez l'accepter, la refuser ou faire une contre-proposition." },
      ],
      cta: { label: "Voir l'offre", url: `${SITE}/messages?c=056a6bc6_052354a8&offre=804cc57f` },
      ...manage,
    },
  },

  // ───── Mises en relation ─────
  {
    id: "connection-request", group: "Mises en relation", name: "Demande de mise en relation",
    when: "Un membre veut entrer en contact avec vous.",
    subject: "Caroline B. souhaite se mettre en relation avec vous",
    target: "Ouvre le profil de Caroline, avec le bouton « Accepter » en évidence.",
    content: {
      preheader: "Acceptez en un clic pour échanger directement avec Caroline.",
      eyebrow: "Réseau", title: "Caroline souhaite vous connaître", mascot: "bonjour",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "**Caroline B.** souhaite se mettre en relation avec vous sur Globly." },
        { type: "facts", rows: [{ label: "Profil", value: "Repreneuse" }, { label: "Secteur recherché", value: "Boulangerie, pâtisserie" }, { label: "Identité", value: "Vérifiée ✓" }] },
      ],
      cta: { label: "Voir la demande", url: `${SITE}/profile/052354a8?demande=1` },
      ...manage,
    },
  },
  {
    id: "connection-accepted", group: "Mises en relation", name: "Mise en relation acceptée",
    when: "La personne à qui vous avez fait une demande l'accepte.",
    subject: "Jean-Pierre M. a accepté votre demande",
    target: "Ouvre une conversation avec Jean-Pierre, prête à écrire.",
    content: {
      preheader: "Vous pouvez maintenant échanger directement.",
      eyebrow: "Réseau", title: "C'est accepté !", mascot: "vente", tone: "success",
      greeting: "Bonjour Caroline,",
      blocks: [{ type: "text", text: "**Jean-Pierre M.** a accepté votre demande de mise en relation. Vous pouvez maintenant lui écrire directement." }],
      cta: { label: "Écrire à Jean-Pierre", url: `${SITE}/messages?avec=d9528693` },
      ...manage,
    },
  },
  {
    id: "nda", group: "Mises en relation", name: "Accord de confidentialité signé",
    when: "Un repreneur signe l'accord pour voir les documents de votre annonce.",
    subject: "Accord de confidentialité signé pour Boulangerie Salengro",
    target: "Ouvre l'annonce directement sur sa salle de données (liste des accès).",
    content: {
      preheader: "Caroline B. a désormais accès à vos documents. Vous gardez la main.",
      eyebrow: "Salle de données", title: "Un repreneur consulte vos documents", mascot: "loupe",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "**Caroline B.** a signé l'accord de confidentialité de **Boulangerie Salengro**. Elle peut maintenant consulter vos documents." },
        { type: "note", text: "Vous pouvez retirer cet accès à tout moment, en un clic, depuis la salle de données.", tone: "brand" },
      ],
      cta: { label: "Voir qui a accès", url: `${SITE}/app?focus=056a6bc6&section=documents` },
      ...manage,
    },
  },
  {
    id: "project-access", group: "Mises en relation", name: "Demande d'accès à un projet",
    when: "Un membre demande à voir les informations de votre projet.",
    subject: "Demande d'accès à votre projet Atelier Bois & Co",
    target: "Ouvre le projet avec la demande à accepter ou refuser.",
    content: {
      preheader: "Caroline B. aimerait consulter votre projet.",
      eyebrow: "Projet", title: "Nouvelle demande d'accès", mascot: "guide",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [{ type: "text", text: "**Caroline B.** demande l'accès aux informations de votre projet **Atelier Bois & Co**. Vous décidez de l'accepter ou non." }],
      cta: { label: "Répondre à la demande", url: `${SITE}/projects?focus=7b1c…&demandes=1` },
      ...manage,
    },
  },

  // ───── Alertes ─────
  {
    id: "digest", group: "Alertes et suivi", name: "Alerte : entreprises qui vous correspondent",
    when: "Chaque matin, s'il y a de nouvelles annonces proches de vos critères.",
    subject: "3 entreprises à reprendre correspondent à vos critères",
    target: "Chaque carte ouvre la fiche de l'annonce ; le bouton ouvre la liste filtrée.",
    content: {
      preheader: "Boulangerie à Lyon, salon de coiffure à Nantes… à découvrir.",
      eyebrow: "Alerte reprise", title: "3 nouvelles entreprises pour vous", mascot: "peche",
      greeting: "Bonjour Caroline,",
      blocks: [
        { type: "text", text: "Voici les annonces publiées depuis hier qui correspondent à vos critères :" },
        { type: "listings", items: [
          { title: "Boulangerie Salengro", meta: "Boulangerie · Lyon 3e", price: "210 000 €", badge: "92 % pour vous", url: `${SITE}/app?focus=056a6bc6` },
          { title: "Fournil des Halles", meta: "Boulangerie · Villeurbanne", price: "165 000 €", badge: "85 % pour vous", url: `${SITE}/app?focus=1` },
          { title: "Pâtisserie Bellecour", meta: "Pâtisserie · Lyon 2e", price: "Prix non communiqué", badge: "78 % pour vous", url: `${SITE}/app?focus=2` },
        ] },
      ],
      cta: { label: "Voir toutes mes correspondances", url: `${SITE}/marketplace?pour-moi=1` },
      footerNote: "Vous recevez cet email car les alertes sont activées sur votre compte.",
      manageUrl: `${SITE}/settings#notifications`, manageLabel: "Désactiver les alertes",
    },
  },
  {
    id: "renewal", group: "Alertes et suivi", name: "Annonce toujours en vente ?",
    when: "Tous les 30 jours pour chaque annonce en ligne.",
    subject: "Votre annonce « Boulangerie Salengro » est-elle toujours en vente ?",
    target: "Un seul clic confirme : l'annonce reste en ligne, sans autre étape.",
    content: {
      preheader: "Un clic suffit pour garder votre annonce en ligne gratuitement.",
      eyebrow: "Mon annonce", title: "Toujours en vente ?", mascot: "fusee",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "Un clic suffit pour garder **Boulangerie Salengro** en ligne gratuitement." },
        { type: "facts", rows: [{ label: "Vues ce mois-ci", value: "214" }, { label: "Messages reçus", value: "6" }, { label: "Ajouts en favoris", value: "11" }] },
      ],
      cta: { label: "Oui, toujours en vente", url: `${SITE}/dashboard?confirmer=056a6bc6` },
      secondary: { label: "Non, je l'ai vendue (la retirer)", url: `${SITE}/dashboard?vendue=056a6bc6` },
      reassurance: "Sans réponse sous 10 jours, l'annonce sera mise en pause. Vous pourrez la réactiver à tout moment.",
      footerNote: "Vous recevez ce mail car vous avez une annonce en ligne sur Globly.",
    },
  },

  // ───── Décisions de l'équipe ─────
  {
    id: "kyc-ok", group: "Décisions de l'équipe Globly", name: "Identité vérifiée",
    when: "L'équipe valide la pièce d'identité.",
    subject: "Votre identité est vérifiée ✓",
    target: "Ouvre votre profil, avec le badge « Vérifié » visible.",
    content: {
      preheader: "Le badge « Vérifié » apparaît maintenant sur votre profil.",
      eyebrow: "Vérification", title: "Votre identité est vérifiée", mascot: "bravo", tone: "success",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "Bonne nouvelle : notre équipe a validé votre pièce d'identité." },
        { type: "checks", items: ["Le badge **« Vérifié »** s'affiche sur votre profil", "Les repreneurs savent qu'ils parlent à une vraie personne", "Vos annonces inspirent davantage confiance"] },
      ],
      cta: { label: "Voir mon profil", url: `${SITE}/profile` },
    },
  },
  {
    id: "kyc-ko", group: "Décisions de l'équipe Globly", name: "Identité non validée",
    when: "L'équipe refuse le document envoyé.",
    subject: "Votre vérification d'identité n'a pas été validée",
    target: "Ouvre votre profil directement sur l'envoi d'un nouveau document.",
    content: {
      preheader: "Vous pouvez envoyer un nouveau document à tout moment.",
      eyebrow: "Vérification", title: "Votre document n'a pas pu être validé", mascot: "reflexion", tone: "warning",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "Notre équipe n'a pas pu valider le document envoyé." },
        { type: "note", title: "Motif indiqué par notre équipe", text: "La photo est floue : les informations de la carte ne sont pas lisibles.", tone: "warning" },
        { type: "text", text: "Pas d'inquiétude : il suffit d'envoyer une nouvelle photo, bien nette et sans reflet." },
      ],
      cta: { label: "Envoyer un nouveau document", url: `${SITE}/profile?verification=1` },
    },
  },
  {
    id: "project-ok", group: "Décisions de l'équipe Globly", name: "Projet vérifié",
    when: "L'équipe valide un projet.",
    subject: "Votre projet Atelier Bois & Co est vérifié",
    target: "Ouvre la fiche du projet.",
    content: {
      preheader: "Le badge « Projet vérifié » s'affiche maintenant sur sa fiche.",
      eyebrow: "Projet", title: "Votre projet est vérifié", mascot: "etoile", tone: "success",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [{ type: "text", text: "Votre projet **Atelier Bois & Co** a été validé par notre équipe. Le badge « Projet vérifié » s'affiche maintenant sur sa fiche." }],
      cta: { label: "Voir mon projet", url: `${SITE}/projects?focus=7b1c…` },
    },
  },
  {
    id: "project-ko", group: "Décisions de l'équipe Globly", name: "Projet non validé",
    when: "L'équipe refuse un projet.",
    subject: "Votre projet Atelier Bois & Co n'a pas été validé",
    target: "Ouvre le projet en mode modification.",
    content: {
      preheader: "Quelques corrections et vous pourrez le renvoyer.",
      eyebrow: "Projet", title: "Votre projet n'a pas été validé", mascot: "reflexion", tone: "warning",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "Notre équipe n'a pas pu valider votre projet **Atelier Bois & Co** en l'état." },
        { type: "note", title: "Motif indiqué par notre équipe", text: "Le chiffre d'affaires indiqué ne correspond pas au bilan joint.", tone: "warning" },
      ],
      cta: { label: "Corriger mon projet", url: `${SITE}/projects?focus=7b1c…&modifier=1` },
    },
  },
  {
    id: "suspended", group: "Décisions de l'équipe Globly", name: "Compte suspendu",
    when: "L'équipe suspend un compte.",
    subject: "Votre compte Globly est suspendu",
    target: "Ouvre la page Contact pour échanger avec l'équipe.",
    content: {
      preheader: "Vous pouvez nous écrire pour en savoir plus.",
      eyebrow: "Compte", title: "Votre compte est suspendu", tone: "danger",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "Votre compte Globly a été suspendu par notre équipe. Vos annonces ne sont plus visibles pour le moment." },
        { type: "note", title: "Motif indiqué par notre équipe", text: "Plusieurs signalements concernant des informations trompeuses.", tone: "danger" },
      ],
      cta: { label: "Écrire à l'équipe", url: `${SITE}/contact?sujet=compte` },
    },
  },
  {
    id: "restored", group: "Décisions de l'équipe Globly", name: "Compte réactivé",
    when: "L'équipe réactive un compte.",
    subject: "Votre compte Globly est réactivé",
    target: "Ouvre votre tableau de bord.",
    content: {
      preheader: "Vos annonces sont de nouveau visibles.",
      eyebrow: "Compte", title: "Bon retour sur Globly", mascot: "bravo", tone: "success",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [{ type: "text", text: "Votre compte est de nouveau actif. Vos annonces sont visibles et vous pouvez reprendre vos échanges." }],
      cta: { label: "Ouvrir mon espace", url: `${SITE}/dashboard` },
    },
  },


  // ───── Paiements et formules ─────
  {
    id: "sub-on", group: "Paiements et formules", name: "Formule activée (Pro ou Business)",
    when: "Juste après la souscription d'une formule (ou le passage de Pro à Business).",
    subject: "Bienvenue dans Globly Pro ✓",
    target: "Ouvre votre espace, avec vos nouveaux avantages déjà actifs.",
    content: {
      preheader: "Votre formule Pro est active : 5 annonces, 20 mises en relation par mois, accès complet.",
      eyebrow: "Ma formule", title: "Bienvenue dans Globly Pro", mascot: "etoile", tone: "success",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "Merci pour votre confiance. Votre formule **Pro** est active dès maintenant." },
        { type: "figure", label: "Votre formule", value: "Pro · 70 € / mois", sub: "Prochain prélèvement le 19 janvier 2027 · sans engagement" },
        { type: "checks", items: ["Jusqu'à **5 annonces** en ligne", "**20 mises en relation** par mois", "Accès complet aux annonces et aux analyses", "Votre email et téléphone visibles sur votre profil"] },
      ],
      cta: { label: "Découvrir mes avantages", url: `${SITE}/dashboard?formule=pro` },
      secondary: { label: "Télécharger ma facture", url: "https://invoice.stripe.com/i/…" },
      footerNote: "Vous pouvez changer de formule ou résilier à tout moment depuis vos paramètres.",
      manageUrl: `${SITE}/settings?abonnement=1`, manageLabel: "Gérer mon abonnement",
    },
  },
  {
    id: "boost-on", group: "Paiements et formules", name: "Mise en avant activée",
    when: "Après le paiement d'une mise en avant (10 €, 30 jours).",
    subject: "Boulangerie Salengro est mise en avant pour 30 jours",
    target: "Ouvre l'annonce mise en avant.",
    content: {
      preheader: "Votre annonce apparaît en tête des résultats jusqu'au 18 janvier.",
      eyebrow: "Mise en avant", title: "Votre annonce est mise en avant", mascot: "fusee", tone: "success",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "**Boulangerie Salengro** apparaît désormais en tête des résultats et sur la carte, avec un badge « À la une »." },
        { type: "facts", rows: [{ label: "Durée", value: "30 jours" }, { label: "Jusqu'au", value: "18 janvier 2027" }, { label: "Montant réglé", value: "10,00 €" }] },
      ],
      cta: { label: "Voir mon annonce", url: `${SITE}/app?focus=056a6bc6` },
      secondary: { label: "Télécharger mon reçu", url: "https://pay.stripe.com/receipts/…" },
    },
  },
  {
    id: "unlock-on", group: "Paiements et formules", name: "Annonce débloquée",
    when: "Après le paiement du déblocage d'une annonce (5 €).",
    subject: "Accès complet débloqué : Boulangerie Salengro",
    target: "Ouvre l'annonce complète (chiffres, analyses, contact).",
    content: {
      preheader: "Chiffres détaillés, analyses et contact du vendeur sont maintenant visibles.",
      eyebrow: "Accès débloqué", title: "L'annonce complète est à vous", mascot: "loupe", tone: "success",
      greeting: "Bonjour Caroline,",
      blocks: [
        { type: "text", text: "Vous avez maintenant accès à tout le contenu de **Boulangerie Salengro** : chiffres détaillés, analyses et prise de contact avec le vendeur." },
        { type: "facts", rows: [{ label: "Montant réglé", value: "5,00 €" }, { label: "Accès", value: "Sans limite de durée" }] },
      ],
      cta: { label: "Voir l'annonce complète", url: `${SITE}/app?focus=056a6bc6` },
      secondary: { label: "Télécharger mon reçu", url: "https://pay.stripe.com/receipts/…" },
    },
  },
  {
    id: "pay-failed", group: "Paiements et formules", name: "Paiement refusé",
    when: "Quand le prélèvement mensuel échoue (carte expirée, refusée…).",
    subject: "Action requise : votre paiement n'est pas passé",
    target: "Ouvre directement la page sécurisée pour changer de carte.",
    content: {
      preheader: "Mettez à jour votre carte pour garder votre formule Pro.",
      eyebrow: "Paiement", title: "Votre paiement n'est pas passé", mascot: "reflexion", tone: "warning",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "Le prélèvement de **70 €** pour votre formule **Pro** a été refusé par votre banque. C'est souvent une carte expirée." },
        { type: "note", title: "Pour garder votre formule", text: "Mettez à jour votre carte avant le **26 décembre**. Sans cela, votre compte repassera en formule gratuite.", tone: "warning" },
      ],
      cta: { label: "Mettre à jour ma carte", url: `${SITE}/settings?abonnement=1` },
      reassurance: "Le paiement est géré par Stripe : Globly ne voit jamais votre numéro de carte.",
    },
  },
  {
    id: "sub-off", group: "Paiements et formules", name: "Formule terminée",
    when: "Quand l'abonnement est résilié ou prend fin.",
    subject: "Votre formule Pro a pris fin",
    target: "Ouvre la page des formules pour la reprendre en un clic.",
    content: {
      preheader: "Votre compte est repassé en formule gratuite. Vos annonces et messages sont conservés.",
      eyebrow: "Ma formule", title: "Votre formule Pro a pris fin", mascot: "reflexion",
      greeting: "Bonjour Jean-Pierre,",
      blocks: [
        { type: "text", text: "Votre compte est repassé en formule **gratuite**. Rien n'est perdu : vos annonces, vos messages et vos favoris sont conservés." },
        { type: "note", text: "En formule gratuite, une seule annonce reste en ligne. Les autres sont mises en pause, et reviennent dès que vous reprenez une formule.", tone: "brand" },
      ],
      cta: { label: "Reprendre ma formule", url: `${SITE}/payment?formule=pro` },
    },
  },
  // ───── Prospection ─────
  {
    id: "prospect", group: "Prospection (écrit par l'équipe)", name: "Mail de prospection",
    when: "Envoyé à la main par l'équipe depuis l'administration (texte libre).",
    subject: "(objet écrit par l'équipe)",
    target: "Présente Globly ; le bouton ouvre la page d'accueil.",
    content: {
      preheader: "Céder votre entreprise sereinement, avec Globly.",
      eyebrow: "Globly", title: "Céder votre entreprise, sereinement",
      greeting: "Bonjour Madame Durand,",
      blocks: [
        { type: "text", text: "Je me permets de vous écrire au sujet de votre boulangerie. Globly aide les dirigeants à trouver un repreneur sérieux, en toute discrétion, sans frais pour publier une annonce." },
        { type: "text", text: "Seriez-vous disponible pour en parler 10 minutes cette semaine ?\n\nBien cordialement,\n**Jahid S.**, Globly" },
      ],
      cta: { label: "Découvrir Globly", url: `${SITE}/` },
      footerNote: "Vous pouvez vous opposer à toute nouvelle prise de contact en répondant simplement « STOP » à cet email.",
    },
  },
];

const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

const groups = [...new Set(items.map((i) => i.group))];
const cards = (g: string) => items.filter((i) => i.group === g).map((i, n) => {
  const html = renderEmail(i.content, { siteUrl: SITE, assetBase: ASSETS });
  writeFileSync(`public/apercu-emails/${i.id}.html`, html);
  writeFileSync(`public/apercu-emails/${i.id}.txt`, renderText(i.content, { siteUrl: SITE }));
  const num = items.indexOf(i) + 1;
  return `<article class="card" id="${i.id}">
    <header>
      <span class="num">${num}</span>
      <div><h3>${esc(i.name)}</h3><p class="when">${esc(i.when)}</p></div>
    </header>
    <div class="inbox"><img src="${ASSETS}/email/logo.png" alt=""><div><b>Globly</b> <span>notifications@globly.fr</span><p class="subj">${esc(i.subject)}</p><p class="pre">${esc(i.content.preheader)}</p></div></div>
    <div class="frame"><div class="mail">${html.slice(html.indexOf(">", html.indexOf("<body")) + 1, html.lastIndexOf("</body>"))}</div></div>
    <p class="target"><b>Le bouton mène à :</b> ${esc(i.target)}</p>
    <a class="open" href="${i.id}.html" target="_blank">Ouvrir en grand ↗</a>
  </article>`;
}).join("\n");

mkdirSync("public/apercu-emails", { recursive: true });
writeFileSync("public/apercu-emails/index.html", `<!DOCTYPE html><html lang="fr"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Emails Globly · aperçu</title>
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600;700&family=Unbounded:wght@600;700&display=swap" rel="stylesheet">
<style>
*{box-sizing:border-box}body{margin:0;background:#F6F5FB;font-family:'Instrument Sans',system-ui,sans-serif;color:#1D1C27}
.top{background:#17162A;color:#fff;padding:36px 40px}.top h1{font-family:Unbounded;margin:0 0 8px;font-size:28px}.top p{margin:0;color:#C9C8D6;max-width:900px;line-height:1.6}
.charte{display:flex;gap:28px;flex-wrap:wrap;margin-top:22px;align-items:center}.sw{display:flex;align-items:center;gap:8px;font-size:13px;color:#C9C8D6}.sw i{width:26px;height:26px;border-radius:8px;display:inline-block;border:1px solid #ffffff30}
.toggle{margin-top:18px}.toggle button{font:inherit;font-weight:700;border:0;border-radius:99px;padding:8px 16px;margin-right:6px;cursor:pointer;background:#ffffff1a;color:#fff}.toggle button.on{background:#5955E8}
main{padding:12px 40px 60px}h2{font-family:Unbounded;font-size:18px;margin:36px 0 16px}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(440px,1fr));gap:24px}
.card{background:#fff;border:1px solid #E4E3EE;border-radius:20px;padding:18px;display:flex;flex-direction:column;gap:12px}
.card header{display:flex;gap:12px;align-items:flex-start}.num{flex:none;width:30px;height:30px;border-radius:99px;background:#5955E8;color:#fff;font-weight:700;display:grid;place-items:center}
.card h3{margin:2px 0 4px;font-size:17px}.when{margin:0;color:#6E6D7A;font-size:14px}
.inbox{display:flex;gap:10px;background:#F6F5FB;border-radius:12px;padding:10px 12px;font-size:13px}.inbox img{width:30px;height:30px}.inbox span{color:#8D8C99}.subj{margin:2px 0;font-weight:700}.pre{margin:0;color:#6E6D7A;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:340px}
.frame{border-radius:14px;overflow:auto;border:1px solid #E4E3EE;height:720px;background:#EFEEF8}.mail{width:640px;transform:scale(.84);transform-origin:top left;}body.mobile .mail{width:370px;transform:none}body.mobile .shell{width:100%!important}body.mobile .pad{padding-left:22px!important;padding-right:22px!important}body.mobile .title{font-size:24px!important}body.mobile .btn{max-width:100%!important}
iframe{border:0;width:100%;height:100%;transform-origin:top left}
body.mobile .grid{grid-template-columns:repeat(auto-fill,minmax(400px,1fr))}body.mobile .frame{width:390px;margin:0 auto;height:780px;border-radius:34px;border:10px solid #17162A}
.target{margin:0;font-size:14px;line-height:1.5;background:#EEEDFE;border-radius:12px;padding:10px 12px}.open{font-size:14px;font-weight:700;color:#5955E8;text-decoration:none}
</style></head><body>
<div class="top"><h1>Emails Globly · aperçu avant mise en place</h1>
<p>${items.length} modèles, tous construits sur la même charte. Chaque carte montre l'email tel qu'il arrive dans la boîte (expéditeur, objet, aperçu), puis l'email lui-même, et l'endroit exact où mène le bouton. Dites-moi par numéro ce qu'il faut retoucher.</p>
<div class="charte">
<span class="sw"><i style="background:#5955E8"></i>Violet Globly #5955E8</span><span class="sw"><i style="background:#3533B1"></i>Violet profond #3533B1</span><span class="sw"><i style="background:#1D1C27"></i>Encre #1D1C27</span><span class="sw"><i style="background:#EFEEF8"></i>Fond lavande #EFEEF8</span><span class="sw"><i style="background:#13795B"></i>Succès</span><span class="sw"><i style="background:#9A5B00"></i>Attention</span>
<span class="sw" style="font-family:Unbounded;color:#fff;font-size:15px">Titres : Unbounded</span><span class="sw" style="color:#fff;font-size:15px">Texte : Instrument Sans, 17 px</span>
</div>
<div class="toggle"><button class="on" onclick="document.body.classList.remove('mobile');this.classList.add('on');this.nextElementSibling.classList.remove('on')">Ordinateur</button><button onclick="document.body.classList.add('mobile');this.classList.add('on');this.previousElementSibling.classList.remove('on')">Téléphone</button></div>
</div>
<main>${groups.map((g) => `<h2>${esc(g)}</h2><div class="grid">${cards(g)}</div>`).join("")}</main>
</body></html>`);
console.log(`ok: ${items.length} emails → email-preview/index.html`);
