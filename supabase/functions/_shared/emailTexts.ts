// Textes des mails propres à la charte (étiquettes, encadrés, boutons
// personnalisés), en 6 langues. Les objets et messages principaux restent
// dans ./i18n.ts.
import type { Lang } from "./i18n.ts";

export type EmailUiTexts = {
  hello: string;          // {name}
  helloNoName: string;
  eyebrow: {
    messaging: string; offer: string; network: string; dataroom: string; project: string;
    alert: string; listing: string; verification: string; account: string;
  };
  activityFooter: string;
  activityManage: string;
  replyTo: string;        // {name}
  offerSubject: string;   // {amount} {listing}
  offerTitle: string;
  offerIntro: string;     // {sender} {listing}
  offerLabel: string;
  offerListed: string;    // {price}
  offerNext: string;
  seeOffer: string;
  connectTitle: string;   // {name}
  factIdentity: string;
  factVerified: string;
  factNotVerified: string;
  factProfile: string;
  factSector: string;
  acceptedTitle: string;
  writeTo: string;        // {name}
  ndaNote: string;
  ndaCta: string;
  renewalViews: string;
  renewalMessages: string;
  renewalFavorites: string;
  renewalSold: string;
  renewalFooter: string;
  digestBadge: string;    // {score}
  digestManage: string;
  kycChecks: [string, string, string];
  kycRetry: string;
  restoredTitle: string;
  restoredText: string;
};

const fr: EmailUiTexts = {
  hello: "Bonjour {name},",
  helloNoName: "Bonjour,",
  eyebrow: { messaging: "Messagerie", offer: "Offre reçue", network: "Réseau", dataroom: "Salle de données", project: "Projet", alert: "Alerte reprise", listing: "Mon annonce", verification: "Vérification", account: "Compte" },
  activityFooter: "Vous recevez ce mail car vous êtes membre de Globly.",
  activityManage: "Choisir les emails que je reçois",
  replyTo: "Répondre à {name}",
  offerSubject: "Nouvelle offre de {amount} pour {listing}",
  offerTitle: "Vous avez reçu une offre",
  offerIntro: "**{sender}** a fait une offre pour votre annonce **{listing}**.",
  offerLabel: "Montant proposé",
  offerListed: "Prix affiché : {price}",
  offerNext: "Vous pouvez l'accepter, la refuser ou faire une contre-proposition.",
  seeOffer: "Voir l'offre",
  connectTitle: "{name} souhaite vous connaître",
  factIdentity: "Identité",
  factVerified: "Vérifiée ✓",
  factNotVerified: "Non vérifiée",
  factProfile: "Profil",
  factSector: "Secteur recherché",
  acceptedTitle: "C'est accepté !",
  writeTo: "Écrire à {name}",
  ndaNote: "Vous pouvez retirer cet accès à tout moment, en un clic, depuis la salle de données.",
  ndaCta: "Voir qui a accès",
  renewalViews: "Vues de l'annonce",
  renewalMessages: "Messages reçus",
  renewalFavorites: "Ajouts en favoris",
  renewalSold: "Non, je l'ai vendue (la retirer)",
  renewalFooter: "Vous recevez ce mail car vous avez une annonce en ligne sur Globly.",
  digestBadge: "{score} % pour vous",
  digestManage: "Désactiver les alertes",
  kycChecks: ["Le badge **« Vérifié »** s'affiche sur votre profil", "Les autres membres savent qu'ils parlent à une vraie personne", "Vos annonces inspirent davantage confiance"],
  kycRetry: "Pas d'inquiétude : il suffit d'envoyer une nouvelle photo, bien nette et sans reflet.",
  restoredTitle: "Bon retour sur Globly",
  restoredText: "Votre compte est de nouveau actif. Vos annonces sont visibles et vous pouvez reprendre vos échanges.",
};

const en: EmailUiTexts = {
  hello: "Hello {name},",
  helloNoName: "Hello,",
  eyebrow: { messaging: "Messages", offer: "Offer received", network: "Network", dataroom: "Data room", project: "Project", alert: "Business alert", listing: "My listing", verification: "Verification", account: "Account" },
  activityFooter: "You are receiving this email because you are a Globly member.",
  activityManage: "Choose which emails I receive",
  replyTo: "Reply to {name}",
  offerSubject: "New offer of {amount} for {listing}",
  offerTitle: "You received an offer",
  offerIntro: "**{sender}** made an offer for your listing **{listing}**.",
  offerLabel: "Amount offered",
  offerListed: "Listed price: {price}",
  offerNext: "You can accept it, decline it or make a counter-offer.",
  seeOffer: "View the offer",
  connectTitle: "{name} would like to connect",
  factIdentity: "Identity",
  factVerified: "Verified ✓",
  factNotVerified: "Not verified",
  factProfile: "Profile",
  factSector: "Sector of interest",
  acceptedTitle: "Accepted!",
  writeTo: "Write to {name}",
  ndaNote: "You can remove this access at any time, in one click, from the data room.",
  ndaCta: "See who has access",
  renewalViews: "Listing views",
  renewalMessages: "Messages received",
  renewalFavorites: "Saved as favourite",
  renewalSold: "No, I sold it (remove it)",
  renewalFooter: "You are receiving this email because you have a listing on Globly.",
  digestBadge: "{score}% match",
  digestManage: "Turn off alerts",
  kycChecks: ["The **“Verified”** badge now shows on your profile", "Other members know they are talking to a real person", "Your listings inspire more trust"],
  kycRetry: "Don't worry: just send a new photo, sharp and without glare.",
  restoredTitle: "Welcome back to Globly",
  restoredText: "Your account is active again. Your listings are visible and you can resume your conversations.",
};

const es: EmailUiTexts = {
  hello: "Hola {name}:",
  helloNoName: "Hola:",
  eyebrow: { messaging: "Mensajes", offer: "Oferta recibida", network: "Red", dataroom: "Sala de datos", project: "Proyecto", alert: "Alerta", listing: "Mi anuncio", verification: "Verificación", account: "Cuenta" },
  activityFooter: "Recibe este correo porque es miembro de Globly.",
  activityManage: "Elegir los correos que recibo",
  replyTo: "Responder a {name}",
  offerSubject: "Nueva oferta de {amount} por {listing}",
  offerTitle: "Ha recibido una oferta",
  offerIntro: "**{sender}** ha hecho una oferta por su anuncio **{listing}**.",
  offerLabel: "Importe propuesto",
  offerListed: "Precio anunciado: {price}",
  offerNext: "Puede aceptarla, rechazarla o hacer una contraoferta.",
  seeOffer: "Ver la oferta",
  connectTitle: "{name} desea conocerle",
  factIdentity: "Identidad",
  factVerified: "Verificada ✓",
  factNotVerified: "No verificada",
  factProfile: "Perfil",
  factSector: "Sector buscado",
  acceptedTitle: "¡Aceptado!",
  writeTo: "Escribir a {name}",
  ndaNote: "Puede retirar este acceso en cualquier momento, con un clic, desde la sala de datos.",
  ndaCta: "Ver quién tiene acceso",
  renewalViews: "Visitas del anuncio",
  renewalMessages: "Mensajes recibidos",
  renewalFavorites: "Añadido a favoritos",
  renewalSold: "No, ya lo vendí (retirarlo)",
  renewalFooter: "Recibe este correo porque tiene un anuncio en Globly.",
  digestBadge: "{score} % para usted",
  digestManage: "Desactivar las alertas",
  kycChecks: ["La insignia **«Verificado»** aparece en su perfil", "Los demás miembros saben que hablan con una persona real", "Sus anuncios inspiran más confianza"],
  kycRetry: "No se preocupe: basta con enviar una nueva foto, nítida y sin reflejos.",
  restoredTitle: "Bienvenido de nuevo a Globly",
  restoredText: "Su cuenta vuelve a estar activa. Sus anuncios son visibles y puede retomar sus conversaciones.",
};

const it: EmailUiTexts = {
  hello: "Buongiorno {name},",
  helloNoName: "Buongiorno,",
  eyebrow: { messaging: "Messaggi", offer: "Offerta ricevuta", network: "Rete", dataroom: "Data room", project: "Progetto", alert: "Avviso", listing: "Il mio annuncio", verification: "Verifica", account: "Account" },
  activityFooter: "Riceve questa email perché è membro di Globly.",
  activityManage: "Scegliere le email che ricevo",
  replyTo: "Rispondere a {name}",
  offerSubject: "Nuova offerta di {amount} per {listing}",
  offerTitle: "Ha ricevuto un'offerta",
  offerIntro: "**{sender}** ha fatto un'offerta per il suo annuncio **{listing}**.",
  offerLabel: "Importo proposto",
  offerListed: "Prezzo indicato: {price}",
  offerNext: "Può accettarla, rifiutarla o fare una controproposta.",
  seeOffer: "Vedere l'offerta",
  connectTitle: "{name} desidera conoscerla",
  factIdentity: "Identità",
  factVerified: "Verificata ✓",
  factNotVerified: "Non verificata",
  factProfile: "Profilo",
  factSector: "Settore cercato",
  acceptedTitle: "Accettato!",
  writeTo: "Scrivere a {name}",
  ndaNote: "Può revocare questo accesso in qualsiasi momento, con un clic, dalla data room.",
  ndaCta: "Vedere chi ha accesso",
  renewalViews: "Visite dell'annuncio",
  renewalMessages: "Messaggi ricevuti",
  renewalFavorites: "Aggiunto ai preferiti",
  renewalSold: "No, l'ho venduta (ritirarla)",
  renewalFooter: "Riceve questa email perché ha un annuncio su Globly.",
  digestBadge: "{score}% per lei",
  digestManage: "Disattivare gli avvisi",
  kycChecks: ["Il badge **«Verificato»** compare sul suo profilo", "Gli altri membri sanno di parlare con una persona reale", "I suoi annunci ispirano più fiducia"],
  kycRetry: "Nessun problema: basta inviare una nuova foto, nitida e senza riflessi.",
  restoredTitle: "Bentornato su Globly",
  restoredText: "Il suo account è di nuovo attivo. I suoi annunci sono visibili e può riprendere le conversazioni.",
};

const pt: EmailUiTexts = {
  hello: "Olá {name},",
  helloNoName: "Olá,",
  eyebrow: { messaging: "Mensagens", offer: "Oferta recebida", network: "Rede", dataroom: "Sala de dados", project: "Projeto", alert: "Alerta", listing: "O meu anúncio", verification: "Verificação", account: "Conta" },
  activityFooter: "Recebe este email porque é membro da Globly.",
  activityManage: "Escolher os emails que recebo",
  replyTo: "Responder a {name}",
  offerSubject: "Nova oferta de {amount} por {listing}",
  offerTitle: "Recebeu uma oferta",
  offerIntro: "**{sender}** fez uma oferta pelo seu anúncio **{listing}**.",
  offerLabel: "Montante proposto",
  offerListed: "Preço anunciado: {price}",
  offerNext: "Pode aceitá-la, recusá-la ou fazer uma contraproposta.",
  seeOffer: "Ver a oferta",
  connectTitle: "{name} gostaria de o conhecer",
  factIdentity: "Identidade",
  factVerified: "Verificada ✓",
  factNotVerified: "Não verificada",
  factProfile: "Perfil",
  factSector: "Setor procurado",
  acceptedTitle: "Aceite!",
  writeTo: "Escrever a {name}",
  ndaNote: "Pode retirar este acesso a qualquer momento, com um clique, a partir da sala de dados.",
  ndaCta: "Ver quem tem acesso",
  renewalViews: "Visualizações do anúncio",
  renewalMessages: "Mensagens recebidas",
  renewalFavorites: "Adicionado aos favoritos",
  renewalSold: "Não, já a vendi (retirar)",
  renewalFooter: "Recebe este email porque tem um anúncio na Globly.",
  digestBadge: "{score}% para si",
  digestManage: "Desativar os alertas",
  kycChecks: ["O selo **«Verificado»** aparece no seu perfil", "Os outros membros sabem que falam com uma pessoa real", "Os seus anúncios inspiram mais confiança"],
  kycRetry: "Não se preocupe: basta enviar uma nova foto, nítida e sem reflexos.",
  restoredTitle: "Bem-vindo de volta à Globly",
  restoredText: "A sua conta está novamente ativa. Os seus anúncios estão visíveis e pode retomar as suas conversas.",
};

const de: EmailUiTexts = {
  hello: "Guten Tag {name},",
  helloNoName: "Guten Tag,",
  eyebrow: { messaging: "Nachrichten", offer: "Angebot erhalten", network: "Netzwerk", dataroom: "Datenraum", project: "Projekt", alert: "Benachrichtigung", listing: "Mein Inserat", verification: "Verifizierung", account: "Konto" },
  activityFooter: "Sie erhalten diese E-Mail, weil Sie Mitglied bei Globly sind.",
  activityManage: "Auswählen, welche E-Mails ich erhalte",
  replyTo: "{name} antworten",
  offerSubject: "Neues Angebot über {amount} für {listing}",
  offerTitle: "Sie haben ein Angebot erhalten",
  offerIntro: "**{sender}** hat ein Angebot für Ihr Inserat **{listing}** abgegeben.",
  offerLabel: "Angebotener Betrag",
  offerListed: "Angegebener Preis: {price}",
  offerNext: "Sie können es annehmen, ablehnen oder ein Gegenangebot machen.",
  seeOffer: "Angebot ansehen",
  connectTitle: "{name} möchte Sie kennenlernen",
  factIdentity: "Identität",
  factVerified: "Verifiziert ✓",
  factNotVerified: "Nicht verifiziert",
  factProfile: "Profil",
  factSector: "Gesuchte Branche",
  acceptedTitle: "Angenommen!",
  writeTo: "{name} schreiben",
  ndaNote: "Sie können diesen Zugang jederzeit mit einem Klick im Datenraum entziehen.",
  ndaCta: "Sehen, wer Zugang hat",
  renewalViews: "Aufrufe des Inserats",
  renewalMessages: "Erhaltene Nachrichten",
  renewalFavorites: "Als Favorit gespeichert",
  renewalSold: "Nein, ich habe verkauft (entfernen)",
  renewalFooter: "Sie erhalten diese E-Mail, weil Sie ein Inserat bei Globly haben.",
  digestBadge: "{score} % passend",
  digestManage: "Benachrichtigungen abschalten",
  kycChecks: ["Das Abzeichen **„Verifiziert“** erscheint in Ihrem Profil", "Andere Mitglieder wissen, dass sie mit einer echten Person sprechen", "Ihre Inserate wirken vertrauenswürdiger"],
  kycRetry: "Keine Sorge: Senden Sie einfach ein neues, scharfes Foto ohne Spiegelungen.",
  restoredTitle: "Willkommen zurück bei Globly",
  restoredText: "Ihr Konto ist wieder aktiv. Ihre Inserate sind sichtbar und Sie können Ihre Gespräche fortsetzen.",
};

export const EMAIL_UI: Record<Lang, EmailUiTexts> = { fr, en, es, it, pt, de };

export const hello = (t: EmailUiTexts, firstName: string) =>
  firstName ? t.hello.replace("{name}", firstName) : t.helloNoName;

// ---------------------------------------------------------------------------
// Paiements et formules
// ---------------------------------------------------------------------------
export type PayTexts = {
  eyebrowPlan: string; eyebrowBoost: string; eyebrowUnlock: string; eyebrowPayment: string;
  subOnSubject: string;   // {plan}
  subOnTitle: string;     // {plan}
  subOnIntro: string;     // {plan}
  subOnLabel: string;
  subOnValue: string;     // {plan} {price}
  subOnNext: string;      // {date}
  subOnCta: string;
  invoice: string;
  receipt: string;
  subManageNote: string;
  subManage: string;
  perks: { pro: string[]; business: string[] };
  boostSubject: string;   // {target}
  boostTitle: string;
  boostIntro: string;     // {target}
  duration: string; days30: string; until: string; paid: string;
  boostCta: string;
  unlockSubject: string;  // {target}
  unlockTitle: string;
  unlockIntro: string;    // {target}
  access: string; noLimit: string;
  unlockCta: string;
  failSubject: string;
  failTitle: string;
  failIntro: string;      // {amount} {plan}
  failNoteTitle: string;
  failNote: string;       // {date}
  failNoteNoDate: string;
  failCta: string;
  failSafe: string;
  offSubject: string;     // {plan}
  offTitle: string;       // {plan}
  offIntro: string;
  offNote: string;
  offCta: string;
};

export const PAY_TEXTS: Record<Lang, PayTexts> = {
  fr: {
    eyebrowPlan: "Ma formule", eyebrowBoost: "Mise en avant", eyebrowUnlock: "Accès débloqué", eyebrowPayment: "Paiement",
    subOnSubject: "Bienvenue dans Globly {plan} ✓", subOnTitle: "Bienvenue dans Globly {plan}",
    subOnIntro: "Merci pour votre confiance. Votre formule **{plan}** est active dès maintenant.",
    subOnLabel: "Votre formule", subOnValue: "{plan} · {price} / mois", subOnNext: "Prochain prélèvement le {date} · sans engagement",
    subOnCta: "Découvrir mes avantages", invoice: "Télécharger ma facture", receipt: "Télécharger mon reçu",
    subManageNote: "Vous pouvez changer de formule ou résilier à tout moment depuis vos paramètres.", subManage: "Gérer mon abonnement",
    perks: {
      pro: ["Jusqu'à **5 annonces** en ligne", "**20 mises en relation** par mois", "Accès complet aux annonces et aux analyses", "Votre email et téléphone visibles sur votre profil"],
      business: ["**Annonces illimitées**", "**Mises en relation illimitées**", "Accès complet aux annonces et aux analyses", "**20 entreprises** à prospecter chaque mois"],
    },
    boostSubject: "{target} est mise en avant pour 30 jours", boostTitle: "Votre annonce est mise en avant",
    boostIntro: "**{target}** apparaît désormais en tête des résultats et sur la carte, avec un badge « À la une ».",
    duration: "Durée", days30: "30 jours", until: "Jusqu'au", paid: "Montant réglé", boostCta: "Voir mon annonce",
    unlockSubject: "Accès complet débloqué : {target}", unlockTitle: "L'annonce complète est à vous",
    unlockIntro: "Vous avez maintenant accès à tout le contenu de **{target}** : chiffres détaillés, analyses et prise de contact.",
    access: "Accès", noLimit: "Sans limite de durée", unlockCta: "Voir l'annonce complète",
    failSubject: "Action requise : votre paiement n'est pas passé", failTitle: "Votre paiement n'est pas passé",
    failIntro: "Le prélèvement de **{amount}** pour votre formule **{plan}** a été refusé par votre banque. C'est souvent une carte expirée.",
    failNoteTitle: "Pour garder votre formule", failNote: "Mettez à jour votre carte avant le **{date}**. Sans cela, votre compte repassera en formule gratuite.",
    failNoteNoDate: "Mettez à jour votre carte dès que possible. Sans cela, votre compte repassera en formule gratuite.",
    failCta: "Mettre à jour ma carte", failSafe: "Le paiement est géré par Stripe : Globly ne voit jamais votre numéro de carte.",
    offSubject: "Votre formule {plan} a pris fin", offTitle: "Votre formule {plan} a pris fin",
    offIntro: "Votre compte est repassé en formule **gratuite**. Rien n'est perdu : vos annonces, vos messages et vos favoris sont conservés.",
    offNote: "En formule gratuite, une seule annonce reste en ligne. Les autres sont mises en pause, et reviennent dès que vous reprenez une formule.",
    offCta: "Reprendre ma formule",
  },
  en: {
    eyebrowPlan: "My plan", eyebrowBoost: "Featured", eyebrowUnlock: "Access unlocked", eyebrowPayment: "Payment",
    subOnSubject: "Welcome to Globly {plan} ✓", subOnTitle: "Welcome to Globly {plan}",
    subOnIntro: "Thank you for your trust. Your **{plan}** plan is active right now.",
    subOnLabel: "Your plan", subOnValue: "{plan} · {price} / month", subOnNext: "Next payment on {date} · cancel anytime",
    subOnCta: "Discover my benefits", invoice: "Download my invoice", receipt: "Download my receipt",
    subManageNote: "You can change plan or cancel at any time from your settings.", subManage: "Manage my subscription",
    perks: {
      pro: ["Up to **5 listings** online", "**20 introductions** per month", "Full access to listings and analyses", "Your email and phone shown on your profile"],
      business: ["**Unlimited listings**", "**Unlimited introductions**", "Full access to listings and analyses", "**20 companies** to prospect each month"],
    },
    boostSubject: "{target} is featured for 30 days", boostTitle: "Your listing is featured",
    boostIntro: "**{target}** now appears at the top of results and on the map, with a “Featured” badge.",
    duration: "Duration", days30: "30 days", until: "Until", paid: "Amount paid", boostCta: "View my listing",
    unlockSubject: "Full access unlocked: {target}", unlockTitle: "The full listing is yours",
    unlockIntro: "You now have access to all of **{target}**: detailed figures, analyses and contact.",
    access: "Access", noLimit: "No time limit", unlockCta: "View the full listing",
    failSubject: "Action needed: your payment did not go through", failTitle: "Your payment did not go through",
    failIntro: "The **{amount}** payment for your **{plan}** plan was declined by your bank. This is often an expired card.",
    failNoteTitle: "To keep your plan", failNote: "Update your card before **{date}**. Otherwise your account will return to the free plan.",
    failNoteNoDate: "Update your card as soon as possible. Otherwise your account will return to the free plan.",
    failCta: "Update my card", failSafe: "Payments are handled by Stripe: Globly never sees your card number.",
    offSubject: "Your {plan} plan has ended", offTitle: "Your {plan} plan has ended",
    offIntro: "Your account is back on the **free** plan. Nothing is lost: your listings, messages and favourites are kept.",
    offNote: "On the free plan, one listing stays online. The others are paused and come back as soon as you resume a plan.",
    offCta: "Resume my plan",
  },
  es: {
    eyebrowPlan: "Mi plan", eyebrowBoost: "Destacado", eyebrowUnlock: "Acceso desbloqueado", eyebrowPayment: "Pago",
    subOnSubject: "Bienvenido a Globly {plan} ✓", subOnTitle: "Bienvenido a Globly {plan}",
    subOnIntro: "Gracias por su confianza. Su plan **{plan}** ya está activo.",
    subOnLabel: "Su plan", subOnValue: "{plan} · {price} / mes", subOnNext: "Próximo cobro el {date} · sin permanencia",
    subOnCta: "Descubrir mis ventajas", invoice: "Descargar mi factura", receipt: "Descargar mi recibo",
    subManageNote: "Puede cambiar de plan o cancelar en cualquier momento desde sus ajustes.", subManage: "Gestionar mi suscripción",
    perks: {
      pro: ["Hasta **5 anuncios** publicados", "**20 contactos** al mes", "Acceso completo a anuncios y análisis", "Su email y teléfono visibles en su perfil"],
      business: ["**Anuncios ilimitados**", "**Contactos ilimitados**", "Acceso completo a anuncios y análisis", "**20 empresas** para prospectar cada mes"],
    },
    boostSubject: "{target} está destacado durante 30 días", boostTitle: "Su anuncio está destacado",
    boostIntro: "**{target}** aparece ahora en cabeza de resultados y en el mapa, con una insignia «Destacado».",
    duration: "Duración", days30: "30 días", until: "Hasta el", paid: "Importe pagado", boostCta: "Ver mi anuncio",
    unlockSubject: "Acceso completo desbloqueado: {target}", unlockTitle: "El anuncio completo es suyo",
    unlockIntro: "Ya tiene acceso a todo el contenido de **{target}**: cifras detalladas, análisis y contacto.",
    access: "Acceso", noLimit: "Sin límite de tiempo", unlockCta: "Ver el anuncio completo",
    failSubject: "Acción necesaria: su pago no se ha realizado", failTitle: "Su pago no se ha realizado",
    failIntro: "El cobro de **{amount}** de su plan **{plan}** ha sido rechazado por su banco. Suele deberse a una tarjeta caducada.",
    failNoteTitle: "Para conservar su plan", failNote: "Actualice su tarjeta antes del **{date}**. Si no, su cuenta volverá al plan gratuito.",
    failNoteNoDate: "Actualice su tarjeta lo antes posible. Si no, su cuenta volverá al plan gratuito.",
    failCta: "Actualizar mi tarjeta", failSafe: "Los pagos los gestiona Stripe: Globly nunca ve el número de su tarjeta.",
    offSubject: "Su plan {plan} ha finalizado", offTitle: "Su plan {plan} ha finalizado",
    offIntro: "Su cuenta ha vuelto al plan **gratuito**. No se pierde nada: sus anuncios, mensajes y favoritos se conservan.",
    offNote: "Con el plan gratuito, un solo anuncio sigue publicado. Los demás quedan en pausa y vuelven en cuanto retome un plan.",
    offCta: "Retomar mi plan",
  },
  it: {
    eyebrowPlan: "Il mio piano", eyebrowBoost: "In evidenza", eyebrowUnlock: "Accesso sbloccato", eyebrowPayment: "Pagamento",
    subOnSubject: "Benvenuto in Globly {plan} ✓", subOnTitle: "Benvenuto in Globly {plan}",
    subOnIntro: "Grazie per la fiducia. Il suo piano **{plan}** è attivo da subito.",
    subOnLabel: "Il suo piano", subOnValue: "{plan} · {price} / mese", subOnNext: "Prossimo addebito il {date} · senza vincoli",
    subOnCta: "Scoprire i miei vantaggi", invoice: "Scaricare la fattura", receipt: "Scaricare la ricevuta",
    subManageNote: "Può cambiare piano o disdire in qualsiasi momento dalle impostazioni.", subManage: "Gestire l'abbonamento",
    perks: {
      pro: ["Fino a **5 annunci** online", "**20 contatti** al mese", "Accesso completo ad annunci e analisi", "Email e telefono visibili sul profilo"],
      business: ["**Annunci illimitati**", "**Contatti illimitati**", "Accesso completo ad annunci e analisi", "**20 aziende** da contattare ogni mese"],
    },
    boostSubject: "{target} è in evidenza per 30 giorni", boostTitle: "Il suo annuncio è in evidenza",
    boostIntro: "**{target}** appare ora in cima ai risultati e sulla mappa, con il badge «In evidenza».",
    duration: "Durata", days30: "30 giorni", until: "Fino al", paid: "Importo pagato", boostCta: "Vedere il mio annuncio",
    unlockSubject: "Accesso completo sbloccato: {target}", unlockTitle: "L'annuncio completo è suo",
    unlockIntro: "Ora ha accesso a tutto il contenuto di **{target}**: cifre dettagliate, analisi e contatto.",
    access: "Accesso", noLimit: "Senza limiti di tempo", unlockCta: "Vedere l'annuncio completo",
    failSubject: "Azione richiesta: il pagamento non è andato a buon fine", failTitle: "Il pagamento non è andato a buon fine",
    failIntro: "L'addebito di **{amount}** per il piano **{plan}** è stato rifiutato dalla banca. Spesso è una carta scaduta.",
    failNoteTitle: "Per mantenere il piano", failNote: "Aggiorni la carta entro il **{date}**. Altrimenti l'account tornerà al piano gratuito.",
    failNoteNoDate: "Aggiorni la carta il prima possibile. Altrimenti l'account tornerà al piano gratuito.",
    failCta: "Aggiornare la carta", failSafe: "I pagamenti sono gestiti da Stripe: Globly non vede mai il numero della carta.",
    offSubject: "Il suo piano {plan} è terminato", offTitle: "Il suo piano {plan} è terminato",
    offIntro: "L'account è tornato al piano **gratuito**. Nulla è perso: annunci, messaggi e preferiti sono conservati.",
    offNote: "Con il piano gratuito resta online un solo annuncio. Gli altri sono in pausa e tornano appena riprende un piano.",
    offCta: "Riprendere il piano",
  },
  pt: {
    eyebrowPlan: "O meu plano", eyebrowBoost: "Destaque", eyebrowUnlock: "Acesso desbloqueado", eyebrowPayment: "Pagamento",
    subOnSubject: "Bem-vindo à Globly {plan} ✓", subOnTitle: "Bem-vindo à Globly {plan}",
    subOnIntro: "Obrigado pela confiança. O seu plano **{plan}** está ativo a partir de agora.",
    subOnLabel: "O seu plano", subOnValue: "{plan} · {price} / mês", subOnNext: "Próxima cobrança a {date} · sem fidelização",
    subOnCta: "Descobrir as minhas vantagens", invoice: "Descarregar a fatura", receipt: "Descarregar o recibo",
    subManageNote: "Pode mudar de plano ou cancelar a qualquer momento nas definições.", subManage: "Gerir a minha subscrição",
    perks: {
      pro: ["Até **5 anúncios** publicados", "**20 contactos** por mês", "Acesso completo a anúncios e análises", "Email e telefone visíveis no perfil"],
      business: ["**Anúncios ilimitados**", "**Contactos ilimitados**", "Acesso completo a anúncios e análises", "**20 empresas** para prospetar por mês"],
    },
    boostSubject: "{target} está em destaque durante 30 dias", boostTitle: "O seu anúncio está em destaque",
    boostIntro: "**{target}** aparece agora no topo dos resultados e no mapa, com o selo «Destaque».",
    duration: "Duração", days30: "30 dias", until: "Até", paid: "Montante pago", boostCta: "Ver o meu anúncio",
    unlockSubject: "Acesso completo desbloqueado: {target}", unlockTitle: "O anúncio completo é seu",
    unlockIntro: "Tem agora acesso a todo o conteúdo de **{target}**: números detalhados, análises e contacto.",
    access: "Acesso", noLimit: "Sem limite de tempo", unlockCta: "Ver o anúncio completo",
    failSubject: "Ação necessária: o seu pagamento não foi aceite", failTitle: "O seu pagamento não foi aceite",
    failIntro: "A cobrança de **{amount}** do plano **{plan}** foi recusada pelo seu banco. Muitas vezes é um cartão expirado.",
    failNoteTitle: "Para manter o seu plano", failNote: "Atualize o cartão antes de **{date}**. Caso contrário, a conta volta ao plano gratuito.",
    failNoteNoDate: "Atualize o cartão o mais depressa possível. Caso contrário, a conta volta ao plano gratuito.",
    failCta: "Atualizar o meu cartão", failSafe: "Os pagamentos são geridos pela Stripe: a Globly nunca vê o número do cartão.",
    offSubject: "O seu plano {plan} terminou", offTitle: "O seu plano {plan} terminou",
    offIntro: "A sua conta voltou ao plano **gratuito**. Nada se perde: anúncios, mensagens e favoritos são mantidos.",
    offNote: "No plano gratuito, só um anúncio fica publicado. Os outros ficam em pausa e voltam assim que retomar um plano.",
    offCta: "Retomar o meu plano",
  },
  de: {
    eyebrowPlan: "Mein Tarif", eyebrowBoost: "Hervorgehoben", eyebrowUnlock: "Zugang freigeschaltet", eyebrowPayment: "Zahlung",
    subOnSubject: "Willkommen bei Globly {plan} ✓", subOnTitle: "Willkommen bei Globly {plan}",
    subOnIntro: "Vielen Dank für Ihr Vertrauen. Ihr Tarif **{plan}** ist ab sofort aktiv.",
    subOnLabel: "Ihr Tarif", subOnValue: "{plan} · {price} / Monat", subOnNext: "Nächste Abbuchung am {date} · jederzeit kündbar",
    subOnCta: "Meine Vorteile entdecken", invoice: "Rechnung herunterladen", receipt: "Beleg herunterladen",
    subManageNote: "Sie können Ihren Tarif jederzeit in den Einstellungen wechseln oder kündigen.", subManage: "Abonnement verwalten",
    perks: {
      pro: ["Bis zu **5 Inserate** online", "**20 Kontaktaufnahmen** pro Monat", "Voller Zugang zu Inseraten und Analysen", "E-Mail und Telefon in Ihrem Profil sichtbar"],
      business: ["**Unbegrenzte Inserate**", "**Unbegrenzte Kontaktaufnahmen**", "Voller Zugang zu Inseraten und Analysen", "**20 Unternehmen** pro Monat ansprechen"],
    },
    boostSubject: "{target} ist 30 Tage lang hervorgehoben", boostTitle: "Ihr Inserat ist hervorgehoben",
    boostIntro: "**{target}** erscheint jetzt ganz oben in den Ergebnissen und auf der Karte, mit dem Abzeichen „Top“.",
    duration: "Dauer", days30: "30 Tage", until: "Bis", paid: "Bezahlter Betrag", boostCta: "Mein Inserat ansehen",
    unlockSubject: "Voller Zugang freigeschaltet: {target}", unlockTitle: "Das vollständige Inserat gehört Ihnen",
    unlockIntro: "Sie haben jetzt Zugang zum gesamten Inhalt von **{target}**: detaillierte Zahlen, Analysen und Kontakt.",
    access: "Zugang", noLimit: "Unbefristet", unlockCta: "Vollständiges Inserat ansehen",
    failSubject: "Handlungsbedarf: Ihre Zahlung ist fehlgeschlagen", failTitle: "Ihre Zahlung ist fehlgeschlagen",
    failIntro: "Die Abbuchung von **{amount}** für Ihren Tarif **{plan}** wurde von Ihrer Bank abgelehnt. Oft ist die Karte abgelaufen.",
    failNoteTitle: "So behalten Sie Ihren Tarif", failNote: "Aktualisieren Sie Ihre Karte vor dem **{date}**. Sonst wechselt Ihr Konto in den kostenlosen Tarif.",
    failNoteNoDate: "Aktualisieren Sie Ihre Karte so bald wie möglich. Sonst wechselt Ihr Konto in den kostenlosen Tarif.",
    failCta: "Karte aktualisieren", failSafe: "Zahlungen werden von Stripe abgewickelt: Globly sieht Ihre Kartennummer nie.",
    offSubject: "Ihr Tarif {plan} ist beendet", offTitle: "Ihr Tarif {plan} ist beendet",
    offIntro: "Ihr Konto ist wieder im **kostenlosen** Tarif. Nichts geht verloren: Inserate, Nachrichten und Favoriten bleiben erhalten.",
    offNote: "Im kostenlosen Tarif bleibt ein Inserat online. Die anderen werden pausiert und kehren zurück, sobald Sie wieder einen Tarif wählen.",
    offCta: "Tarif wieder aufnehmen",
  },
};
