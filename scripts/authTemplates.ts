// Modèles des mails Supabase Auth (voir scripts/auth-email-templates.ts).
import { renderEmail, type EmailContent } from "../supabase/functions/_shared/emailLayout.ts";

const SITE = "{{ .SiteURL }}";
const link = (type: string) => `${SITE}/login?token_hash={{ .TokenHash }}&type=${type}`;

const templates: Record<string, { subject: string; content: EmailContent }> = {
  confirmation: {
    subject: "Votre code Globly : {{ .Token }}",
    content: {
      preheader: "Tapez ce code sur Globly pour activer votre compte. Il est valable 1 heure.",
      eyebrow: "Inscription", title: "Votre code de confirmation", mascot: "cle",
      greeting: "Bienvenue sur Globly,",
      blocks: [
        { type: "text", text: "Pour activer votre compte, tapez ce code à 6 chiffres sur la page d'inscription :" },
        { type: "code", code: "{{ .Token }}", hint: "Valable 1 heure", oneClick: { label: "valider mon compte en un clic, sans taper le code", url: link("signup") } },
        { type: "text", text: "Vous n'avez pas créé de compte ? Ignorez simplement ce message : rien ne sera activé." },
      ],
      reassurance: "Ne communiquez jamais ce code, même à quelqu'un qui se présente comme Globly.",
    },
  },
  recovery: {
    subject: "Choisissez un nouveau mot de passe",
    content: {
      preheader: "Un clic pour choisir un nouveau mot de passe. Le lien est valable 1 heure.",
      eyebrow: "Sécurité", title: "Choisissez un nouveau mot de passe", mascot: "reflexion",
      greeting: "Bonjour,",
      blocks: [{ type: "text", text: "Vous avez demandé à changer votre mot de passe. Cliquez sur le bouton ci-dessous, puis tapez votre nouveau mot de passe." }],
      cta: { label: "Choisir mon nouveau mot de passe", url: link("recovery") },
      reassurance: "Ce lien est valable 1 heure. Si vous n'avez rien demandé, ignorez ce mail : votre mot de passe actuel reste valable.",
    },
  },
  email_change: {
    subject: "Confirmez votre nouvelle adresse email",
    content: {
      preheader: "Un clic pour confirmer votre nouvelle adresse sur Globly.",
      eyebrow: "Sécurité", title: "Confirmez votre nouvelle adresse", mascot: "guide",
      greeting: "Bonjour,",
      blocks: [
        { type: "text", text: "Vous avez demandé à utiliser cette adresse pour votre compte Globly :" },
        { type: "facts", rows: [{ label: "Nouvelle adresse", value: "{{ .NewEmail }}" }] },
      ],
      cta: { label: "Confirmer cette adresse", url: link("email_change") },
      reassurance: "Vous n'êtes pas à l'origine de cette demande ? Ne cliquez pas et écrivez-nous depuis la page Contact.",
    },
  },
  magic_link: {
    subject: "Votre lien de connexion Globly",
    content: {
      preheader: "Un clic pour vous connecter à Globly. Le lien est valable 1 heure.",
      eyebrow: "Connexion", title: "Connectez-vous en un clic", mascot: "cle",
      greeting: "Bonjour,",
      blocks: [{ type: "text", text: "Cliquez sur le bouton ci-dessous pour vous connecter à votre compte Globly." }],
      cta: { label: "Me connecter", url: link("magiclink") },
      reassurance: "Ce lien est valable 1 heure. Si vous n'avez rien demandé, ignorez ce mail.",
    },
  },
  invite: {
    subject: "Vous êtes invité sur Globly",
    content: {
      preheader: "Un clic pour activer votre compte Globly.",
      eyebrow: "Invitation", title: "Bienvenue sur Globly", mascot: "bonjour",
      greeting: "Bonjour,",
      blocks: [{ type: "text", text: "Un compte Globly a été créé pour vous. Cliquez sur le bouton ci-dessous pour l'activer." }],
      cta: { label: "Activer mon compte", url: "{{ .ConfirmationURL }}" },
    },
  },
  reauthentication: {
    subject: "Votre code de vérification Globly : {{ .Token }}",
    content: {
      preheader: "Tapez ce code sur Globly pour confirmer l'opération.",
      eyebrow: "Sécurité", title: "Votre code de vérification", mascot: "cle",
      greeting: "Bonjour,",
      blocks: [
        { type: "text", text: "Pour confirmer cette opération sur votre compte, tapez ce code :" },
        { type: "code", code: "{{ .Token }}", hint: "Valable quelques minutes" },
      ],
      reassurance: "Ne communiquez jamais ce code, même à quelqu'un qui se présente comme Globly.",
    },
  },
};


/** Objet + HTML de chaque modèle, prêts pour Supabase. */
export function buildAuthTemplates(): Record<string, { subject: string; html: string }> {
  const out: Record<string, { subject: string; html: string }> = {};
  for (const [name, t] of Object.entries(templates)) {
    out[name] = { subject: t.subject, html: renderEmail(t.content, { siteUrl: "https://globly.fr" }) };
  }
  return out;
}
