// Charte des emails Globly : un seul gabarit pour tous les envois.
//
// Identité : globe Globly + mot « Globly » en Unbounded, violet #5955E8,
// encre #1D1C27, fond lavande #EFEEF8, mascotte Globi en tête de mail.
// Lisibilité d'abord (public de 45 ans et plus) : texte 17 px, fort
// contraste, un seul bouton large par mail, lien de secours en clair.
//
// Rendu sûr dans Gmail, Outlook, Apple Mail : tableaux, styles en ligne,
// bouton « bulletproof » (VML pour Outlook), aucun JavaScript, images
// avec texte alternatif. Chaque mail a aussi une version texte.
//
// Ce module n'utilise aucune API Deno : il sert aux fonctions Edge et au
// script d'aperçu (scripts/email-preview.ts).

export const BRAND = {
  name: "Globly",
  violet: "#5955E8",
  violetDeep: "#3533B1",
  violetSoft: "#EEEDFE",
  ink: "#1D1C27",
  text: "#3F3E4B",
  muted: "#6E6D7A",
  line: "#E4E3EE",
  page: "#EFEEF8",
  night: "#17162A",
  success: "#13795B",
  successSoft: "#E6F6EF",
  warning: "#9A5B00",
  warningSoft: "#FFF4E0",
  danger: "#B42318",
  dangerSoft: "#FDECEA",
} as const;

const FONT_TITLE = "'Unbounded','Helvetica Neue',Helvetica,Arial,sans-serif";
const FONT_BODY = "'Instrument Sans',-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif";

export type Mascot =
  | "bonjour" | "bravo" | "cle" | "etoile" | "fusee" | "guide"
  | "loupe" | "offre" | "peche" | "reflexion" | "vente";

export type Tone = "brand" | "success" | "warning" | "danger";

export type Block =
  /** paragraphe ; **gras** autorisé */
  | { type: "text"; text: string }
  /** message cité (bulle) avec son auteur */
  | { type: "quote"; author?: string; text: string }
  /** grand code à saisir */
  | { type: "code"; code: string; hint?: string; oneClick?: { label: string; url: string } }
  /** carte « chiffre clé » (montant d'une offre…) */
  | { type: "figure"; label: string; value: string; sub?: string }
  /** liste de lignes libellé / valeur */
  | { type: "facts"; rows: { label: string; value: string }[] }
  /** encadré coloré (motif d'un refus, conseil…) */
  | { type: "note"; title?: string; text: string; tone?: Tone }
  /** cartes d'annonces (alerte de reprise) */
  | { type: "listings"; items: { title: string; meta: string; price: string; badge?: string; url: string }[] }
  /** courte liste à puces cochées */
  | { type: "checks"; items: string[] };

export type EmailContent = {
  /** texte d'aperçu affiché par la boîte mail à côté de l'objet */
  preheader: string;
  /** petit libellé au-dessus du titre : « Messagerie », « Sécurité »… */
  eyebrow: string;
  title: string;
  mascot?: Mascot;
  tone?: Tone;
  /** « Bonjour Marie, » */
  greeting?: string;
  blocks: Block[];
  cta?: { label: string; url: string };
  /** lien discret sous le bouton */
  secondary?: { label: string; url: string };
  /** phrase rassurante sous le bouton (sécurité, délai…) */
  reassurance?: string;
  /** pourquoi ce mail + lien de réglage */
  footerNote?: string;
  manageUrl?: string;
  manageLabel?: string;
};

export type RenderOptions = {
  /** adresse du site, sans « / » final : https://globly.fr */
  siteUrl: string;
  /** adresse des images (par défaut siteUrl) */
  assetBase?: string;
  lang?: string;
};


/** Textes fixes du gabarit, dans la langue du destinataire. */
export const LAYOUT_TEXTS = {
  fr: { tagline: "Céder et reprendre une entreprise, simplement.", mySpace: "Mon espace", help: "Aide", write: "Nous écrire", fallback: "Le bouton ne fonctionne pas ? Copiez cette adresse dans votre navigateur :", never: "Globly ne vous demandera jamais votre mot de passe par email.", copy: "Cliquez sur le code pour le copier", or: "ou", see: "Voir", code: "Votre code", manage: "Gérer mes emails" },
  en: { tagline: "Selling and buying a business, made simple.", mySpace: "My space", help: "Help", write: "Contact us", fallback: "Button not working? Copy this address into your browser:", never: "Globly will never ask for your password by email.", copy: "Click the code to copy it", or: "or", see: "View", code: "Your code", manage: "Manage my emails" },
  es: { tagline: "Vender y comprar una empresa, de forma sencilla.", mySpace: "Mi espacio", help: "Ayuda", write: "Escríbanos", fallback: "¿El botón no funciona? Copie esta dirección en su navegador:", never: "Globly nunca le pedirá su contraseña por correo.", copy: "Haga clic en el código para copiarlo", or: "o", see: "Ver", code: "Su código", manage: "Gestionar mis correos" },
  it: { tagline: "Cedere e rilevare un'azienda, semplicemente.", mySpace: "Il mio spazio", help: "Aiuto", write: "Scriveteci", fallback: "Il pulsante non funziona? Copi questo indirizzo nel browser:", never: "Globly non le chiederà mai la password via email.", copy: "Clicchi sul codice per copiarlo", or: "oppure", see: "Vedi", code: "Il suo codice", manage: "Gestisci le mie email" },
  pt: { tagline: "Vender e comprar uma empresa, de forma simples.", mySpace: "O meu espaço", help: "Ajuda", write: "Escreva-nos", fallback: "O botão não funciona? Copie este endereço para o seu navegador:", never: "A Globly nunca lhe pedirá a palavra-passe por email.", copy: "Clique no código para o copiar", or: "ou", see: "Ver", code: "O seu código", manage: "Gerir os meus emails" },
  de: { tagline: "Unternehmen verkaufen und übernehmen – ganz einfach.", mySpace: "Mein Bereich", help: "Hilfe", write: "Schreiben Sie uns", fallback: "Die Schaltfläche funktioniert nicht? Kopieren Sie diese Adresse in Ihren Browser:", never: "Globly wird Sie nie per E-Mail nach Ihrem Passwort fragen.", copy: "Klicken Sie auf den Code, um ihn zu kopieren", or: "oder", see: "Ansehen", code: "Ihr Code", manage: "Meine E-Mails verwalten" },
} as const;
type LayoutLang = keyof typeof LAYOUT_TEXTS;
const lt = (lang?: string) => LAYOUT_TEXTS[(lang && lang in LAYOUT_TEXTS ? lang : "fr") as LayoutLang];

const esc = (s: string) =>
  String(s ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

/** échappe puis applique **gras** et les retours à la ligne */
const rich = (s: string) =>
  esc(s).replace(/\*\*(.+?)\*\*/g, `<strong style="color:${BRAND.ink};font-weight:700;">$1</strong>`).replace(/\n/g, "<br>");

const plain = (s: string) => String(s ?? "").replace(/\*\*(.+?)\*\*/g, "$1");

const toneColors = (tone: Tone = "brand") => ({
  brand: { fg: BRAND.violetDeep, bg: BRAND.violetSoft },
  success: { fg: BRAND.success, bg: BRAND.successSoft },
  warning: { fg: BRAND.warning, bg: BRAND.warningSoft },
  danger: { fg: BRAND.danger, bg: BRAND.dangerSoft },
}[tone]);

function block(b: Block, T: ReturnType<typeof lt>): string {
  switch (b.type) {
    case "text":
      return `<p style="margin:0 0 18px;font-family:${FONT_BODY};font-size:17px;line-height:1.65;color:${BRAND.text};">${rich(b.text)}</p>`;
    case "quote":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:4px 0 22px;"><tr><td style="background:${BRAND.violetSoft};border-radius:4px 18px 18px 18px;padding:18px 20px;">
        ${b.author ? `<p style="margin:0 0 6px;font-family:${FONT_BODY};font-size:13px;font-weight:700;letter-spacing:.04em;text-transform:uppercase;color:${BRAND.violetDeep};">${esc(b.author)}</p>` : ""}
        <p style="margin:0;font-family:${FONT_BODY};font-size:17px;line-height:1.6;color:${BRAND.ink};">${rich(b.text)}</p>
      </td></tr></table>`;
    case "code":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;"><tr><td align="center" style="background:${BRAND.violetSoft};border:2px dashed #C9C6F7;border-radius:18px;padding:22px 12px;">
        <p style="margin:0;font-family:${FONT_TITLE};font-size:40px;font-weight:700;letter-spacing:12px;color:${BRAND.ink};padding-left:12px;-webkit-user-select:all;user-select:all;">${esc(b.code)}</p>
        <p style="margin:8px 0 0;font-family:${FONT_BODY};font-size:13px;font-weight:600;color:${BRAND.violetDeep};">${esc(T.copy)}</p>
        ${b.hint ? `<p style="margin:6px 0 0;font-family:${FONT_BODY};font-size:14px;color:${BRAND.muted};">${esc(b.hint)}</p>` : ""}
      </td></tr></table>
      ${b.oneClick ? `<p style="margin:-8px 0 22px;text-align:center;font-family:${FONT_BODY};font-size:15px;color:${BRAND.muted};">${esc(T.or)}&nbsp; <a href="${esc(b.oneClick.url)}" style="color:${BRAND.violet};font-weight:700;text-decoration:underline;">${esc(b.oneClick.label)}</a></p>` : ""}`;
    case "figure":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:6px 0 22px;"><tr><td style="background:${BRAND.night};border-radius:18px;padding:22px 24px;">
        <p style="margin:0 0 6px;font-family:${FONT_BODY};font-size:13px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:#A9A6F5;">${esc(b.label)}</p>
        <p style="margin:0;font-family:${FONT_TITLE};font-size:34px;font-weight:700;color:#FFFFFF;">${esc(b.value)}</p>
        ${b.sub ? `<p style="margin:8px 0 0;font-family:${FONT_BODY};font-size:15px;color:#C9C8D6;">${esc(b.sub)}</p>` : ""}
      </td></tr></table>`;
    case "facts":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;border:1px solid ${BRAND.line};border-radius:16px;">
        ${b.rows.map((r, i) => `<tr><td style="padding:14px 18px;${i ? `border-top:1px solid ${BRAND.line};` : ""}font-family:${FONT_BODY};font-size:15px;color:${BRAND.muted};">${esc(r.label)}</td><td align="right" style="padding:14px 18px;${i ? `border-top:1px solid ${BRAND.line};` : ""}font-family:${FONT_BODY};font-size:16px;font-weight:700;color:${BRAND.ink};">${esc(r.value)}</td></tr>`).join("")}
      </table>`;
    case "note": {
      const c = toneColors(b.tone);
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;"><tr><td style="background:${c.bg};border-left:4px solid ${c.fg};border-radius:12px;padding:16px 18px;">
        ${b.title ? `<p style="margin:0 0 6px;font-family:${FONT_BODY};font-size:14px;font-weight:700;color:${c.fg};">${esc(b.title)}</p>` : ""}
        <p style="margin:0;font-family:${FONT_BODY};font-size:16px;line-height:1.6;color:${BRAND.ink};">${rich(b.text)}</p>
      </td></tr></table>`;
    }
    case "listings":
      return b.items.map((l) => `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 12px;"><tr><td style="border:1px solid ${BRAND.line};border-radius:16px;padding:0;">
        <a href="${esc(l.url)}" style="display:block;text-decoration:none;padding:16px 18px;">
          <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
            <td valign="top">
              ${l.badge ? `<span style="display:inline-block;background:${BRAND.successSoft};color:${BRAND.success};font-family:${FONT_BODY};font-size:12px;font-weight:700;border-radius:99px;padding:3px 10px;margin-bottom:8px;">${esc(l.badge)}</span>` : ""}
              <p style="margin:0 0 4px;font-family:${FONT_BODY};font-size:17px;font-weight:700;color:${BRAND.ink};">${esc(l.title)}</p>
              <p style="margin:0;font-family:${FONT_BODY};font-size:14px;color:${BRAND.muted};">${esc(l.meta)}</p>
            </td>
            <td valign="top" align="right" style="padding-left:12px;white-space:nowrap;">
              <p style="margin:0;font-family:${FONT_BODY};font-size:16px;font-weight:700;color:${BRAND.violet};">${esc(l.price)}</p>
              <p style="margin:6px 0 0;font-family:${FONT_BODY};font-size:14px;font-weight:700;color:${BRAND.violet};">${esc(T.see)}&nbsp;→</p>
            </td>
          </tr></table>
        </a>
      </td></tr></table>`).join("");
    case "checks":
      return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 22px;">
        ${b.items.map((it) => `<tr><td width="30" valign="top" style="padding:4px 0;"><span style="display:inline-block;width:22px;height:22px;line-height:22px;text-align:center;border-radius:99px;background:${BRAND.successSoft};color:${BRAND.success};font-family:${FONT_BODY};font-size:13px;font-weight:700;">✓</span></td><td style="padding:4px 0;font-family:${FONT_BODY};font-size:16px;line-height:1.5;color:${BRAND.text};">${rich(it)}</td></tr>`).join("")}
      </table>`;
  }
}

function button(label: string, url: string): string {
  const u = esc(url);
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 6px;"><tr><td align="center">
    <!--[if mso]><v:roundrect xmlns:v="urn:schemas-microsoft-com:vml" xmlns:w="urn:schemas-microsoft-com:office:word" href="${u}" style="height:58px;v-text-anchor:middle;width:440px;" arcsize="26%" stroke="f" fillcolor="${BRAND.violet}"><w:anchorlock/><center style="color:#ffffff;font-family:Arial,sans-serif;font-size:18px;font-weight:bold;">${esc(label)}</center></v:roundrect><![endif]-->
    <!--[if !mso]><!-- --><a href="${u}" class="btn" style="display:block;max-width:440px;margin:0 auto;background:${BRAND.violet};background-image:linear-gradient(135deg,#6C68F5 0%,${BRAND.violet} 45%,${BRAND.violetDeep} 100%);color:#FFFFFF;text-decoration:none;font-family:${FONT_BODY};font-size:18px;font-weight:700;line-height:58px;height:58px;border-radius:15px;text-align:center;box-shadow:0 10px 24px rgba(89,85,232,.35);">${esc(label)}&nbsp;&nbsp;→</a><!--<![endif]-->
  </td></tr></table>`;
}

/** Mail complet (HTML) aux couleurs de Globly. */
export function renderEmail(c: EmailContent, o: RenderOptions): string {
  const site = o.siteUrl.replace(/\/$/, "");
  const assets = (o.assetBase || site).replace(/\/$/, "");
  const tone = toneColors(c.tone);
  const T = lt(o.lang);
  const mascot = c.mascot
    ? `<tr><td align="center" style="padding:30px 32px 0;"><img src="${assets}/email/globi-${c.mascot}.png" width="132" height="132" alt="" style="display:block;width:132px;height:132px;object-fit:contain;border:0;"></td></tr>`
    : "";

  return `<!DOCTYPE html>
<html lang="${esc(o.lang || "fr")}" xmlns:v="urn:schemas-microsoft-com:vml" xmlns:o="urn:schemas-microsoft-com:office:office">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="color-scheme" content="light">
<meta name="supported-color-schemes" content="light">
<title>${esc(c.title)}</title>
<!--[if mso]><noscript><xml><o:OfficeDocumentSettings><o:PixelsPerInch>96</o:PixelsPerInch></o:OfficeDocumentSettings></xml></noscript><![endif]-->
<link href="https://fonts.googleapis.com/css2?family=Instrument+Sans:wght@400;600;700&family=Unbounded:wght@600;700&display=swap" rel="stylesheet">
<style>
  body{margin:0;padding:0;background:${BRAND.page};-webkit-text-size-adjust:100%;}
  a{color:${BRAND.violet};}
  @media (max-width:620px){
    .shell{width:100%!important;}
    .pad{padding-left:22px!important;padding-right:22px!important;}
    .title{font-size:24px!important;}
    .btn{max-width:100%!important;}
  }
</style>
</head>
<body style="margin:0;padding:0;background:${BRAND.page};">
<div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">${esc(c.preheader)}${"&#8199;&#65279;&#847; ".repeat(40)}</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:${BRAND.page};">
<tr><td align="center" style="padding:28px 12px 36px;">
  <table role="presentation" class="shell" width="600" cellpadding="0" cellspacing="0" style="width:600px;max-width:600px;">

    <!-- En-tête -->
    <tr><td style="padding:0 4px 18px;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0"><tr>
        <td valign="middle"><a href="${site}" style="text-decoration:none;">
          <img src="${assets}/email/logo.png" width="38" height="38" alt="" style="display:inline-block;vertical-align:middle;width:38px;height:38px;border:0;">
          <span style="display:inline-block;vertical-align:middle;margin-left:10px;font-family:${FONT_TITLE};font-size:22px;font-weight:700;letter-spacing:-.01em;color:${BRAND.ink};">Globly</span>
        </a></td>
        <td valign="middle" align="right"><span style="display:inline-block;font-family:${FONT_BODY};font-size:12px;font-weight:700;letter-spacing:.08em;text-transform:uppercase;color:${tone.fg};background:${tone.bg};border-radius:99px;padding:6px 12px;">${esc(c.eyebrow)}</span></td>
      </tr></table>
    </td></tr>

    <!-- Carte -->
    <tr><td style="background:#FFFFFF;border-radius:26px;box-shadow:0 18px 48px rgba(35,32,90,.08);overflow:hidden;">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;border-radius:26px;overflow:hidden;">
        <tr><td style="height:6px;line-height:6px;font-size:0;background:${BRAND.violet};background-image:linear-gradient(90deg,#8B87FF,${BRAND.violet},${BRAND.violetDeep});">&nbsp;</td></tr>
        ${mascot}
        <tr><td class="pad" style="padding:${c.mascot ? "18px" : "36px"} 44px 8px;">
          <h1 class="title" style="margin:0 0 18px;font-family:${FONT_TITLE};font-size:27px;line-height:1.25;font-weight:700;letter-spacing:-.01em;color:${BRAND.ink};text-align:${c.mascot ? "center" : "left"};">${esc(c.title)}</h1>
          ${c.greeting ? `<p style="margin:0 0 14px;font-family:${FONT_BODY};font-size:17px;line-height:1.6;color:${BRAND.ink};font-weight:600;">${esc(c.greeting)}</p>` : ""}
          ${c.blocks.map((b) => block(b, T)).join("\n")}
          ${c.cta ? button(c.cta.label, c.cta.url) : ""}
          ${c.secondary ? `<p style="margin:14px 0 0;text-align:center;font-family:${FONT_BODY};font-size:15px;"><a href="${esc(c.secondary.url)}" style="color:${BRAND.violet};font-weight:600;text-decoration:underline;">${esc(c.secondary.label)}</a></p>` : ""}
          ${c.reassurance ? `<p style="margin:18px 0 0;text-align:center;font-family:${FONT_BODY};font-size:14px;line-height:1.55;color:${BRAND.muted};">${esc(c.reassurance)}</p>` : ""}
        </td></tr>
        ${c.cta ? `<tr><td class="pad" style="padding:20px 44px 32px;">
          <p style="margin:0;padding-top:18px;border-top:1px solid ${BRAND.line};font-family:${FONT_BODY};font-size:13px;line-height:1.6;color:${BRAND.muted};">${esc(T.fallback)}<br><a href="${esc(c.cta.url)}" style="color:${BRAND.violet};word-break:break-all;">${esc(c.cta.url)}</a></p>
        </td></tr>` : `<tr><td style="height:28px;font-size:0;">&nbsp;</td></tr>`}
      </table>
    </td></tr>

    <!-- Pied de mail -->
    <tr><td class="pad" align="center" style="padding:28px 36px 0;">
      <p style="margin:0 0 10px;font-family:${FONT_TITLE};font-size:13px;font-weight:600;color:${BRAND.ink};">Globly · ${esc(T.tagline)}</p>
      <p style="margin:0 0 12px;font-family:${FONT_BODY};font-size:13px;line-height:1.6;color:${BRAND.muted};">
        <a href="${site}/dashboard" style="color:${BRAND.muted};text-decoration:underline;">${esc(T.mySpace)}</a>&nbsp;·&nbsp;
        <a href="${site}/faq" style="color:${BRAND.muted};text-decoration:underline;">${esc(T.help)}</a>&nbsp;·&nbsp;
        <a href="${site}/contact" style="color:${BRAND.muted};text-decoration:underline;">${esc(T.write)}</a>
      </p>
      ${c.footerNote ? `<p style="margin:0 0 8px;font-family:${FONT_BODY};font-size:12px;line-height:1.6;color:#8D8C99;">${esc(c.footerNote)}${c.manageUrl ? ` <a href="${esc(c.manageUrl)}" style="color:#8D8C99;text-decoration:underline;">${esc(c.manageLabel || T.manage)}</a>` : ""}</p>` : ""}
      <p style="margin:0;font-family:${FONT_BODY};font-size:12px;line-height:1.6;color:#A3A2AE;">${esc(T.never)}<br>© ${new Date().getFullYear()} Globly · <a href="${site}" style="color:#A3A2AE;text-decoration:none;">globly.fr</a></p>
    </td></tr>

  </table>
</td></tr>
</table>
</body>
</html>`;
}

/** Version texte du même mail (meilleure délivrabilité, lecteurs d'écran). */
export function renderText(c: EmailContent, o: RenderOptions): string {
  const site = o.siteUrl.replace(/\/$/, "");
  const T = lt(o.lang);
  const lines: string[] = [c.title.toUpperCase(), ""];
  if (c.greeting) lines.push(c.greeting, "");
  for (const b of c.blocks) {
    switch (b.type) {
      case "text": lines.push(plain(b.text), ""); break;
      case "quote": lines.push(`${b.author ? b.author + " : " : ""}« ${plain(b.text)} »`, ""); break;
      case "code": lines.push(`${T.code} : ${b.code}`, b.hint || "", ""); break;
      case "figure": lines.push(`${b.label} : ${b.value}${b.sub ? ` (${b.sub})` : ""}`, ""); break;
      case "facts": b.rows.forEach((r) => lines.push(`- ${r.label} : ${r.value}`)); lines.push(""); break;
      case "note": lines.push(`${b.title ? b.title + " : " : ""}${plain(b.text)}`, ""); break;
      case "listings": b.items.forEach((l) => lines.push(`- ${l.title} (${l.meta}) ${l.price} : ${l.url}`)); lines.push(""); break;
      case "checks": b.items.forEach((it) => lines.push(`✓ ${plain(it)}`)); lines.push(""); break;
    }
  }
  if (c.cta) lines.push(`${c.cta.label} : ${c.cta.url}`, "");
  if (c.secondary) lines.push(`${c.secondary.label} : ${c.secondary.url}`, "");
  if (c.reassurance) lines.push(c.reassurance, "");
  lines.push("—", `Globly · ${T.tagline}`, site);
  if (c.footerNote) lines.push(c.footerNote + (c.manageUrl ? ` ${c.manageUrl}` : ""));
  return lines.join("\n").replace(/\n{3,}/g, "\n\n").trim() + "\n";
}
