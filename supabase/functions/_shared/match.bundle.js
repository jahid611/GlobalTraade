// src/lib/siret.ts
function isValidSiret(raw) {
  const s = (raw ?? "").trim();
  if (!/^\d{14}$/.test(s)) return false;
  if (/^(\d)\1{13}$/.test(s)) return false;
  let sum = 0;
  for (let i = 0; i < 14; i++) {
    let d = Number(s[13 - i]);
    if (i % 2 === 1) {
      d *= 2;
      if (d > 9) d -= 9;
    }
    sum += d;
  }
  if (sum % 10 === 0) return true;
  return s.startsWith("356000000") && [...s].reduce((total, d) => total + Number(d), 0) % 5 === 0;
}

// src/lib/markets.ts
var MARKET_CODES = ["FR", "ES", "PT", "DE", "IT", "GB"];
var digits = (raw) => (raw || "").replace(/\D/g, "");
var alnum = (raw) => (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
function isValidNipc(raw) {
  const d = digits(raw);
  if (!/^\d{9}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 8; i++) sum += Number(d[i]) * (9 - i);
  const check = 11 - sum % 11;
  return Number(d[8]) === (check >= 10 ? 0 : check);
}
function isValidPartitaIva(raw) {
  const d = digits(raw);
  if (!/^\d{11}$/.test(d)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let n = Number(d[i]);
    if (i % 2 === 1) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return (10 - sum % 10) % 10 === Number(d[10]);
}
var DNI_LETTERS = "TRWAGMYFPDXBNJZSQVHLCKE";
function isValidNif(raw) {
  const v = alnum(raw);
  if (/^\d{8}[A-Z]$/.test(v)) return DNI_LETTERS[Number(v.slice(0, 8)) % 23] === v[8];
  if (/^[XYZ]\d{7}[A-Z]$/.test(v)) return DNI_LETTERS[Number("XYZ".indexOf(v[0]) + v.slice(1, 8)) % 23] === v[8];
  if (!/^[ABCDEFGHJNPQRSUVW]\d{7}[0-9A-J]$/.test(v)) return false;
  const d = v.slice(1, 8);
  let sum = 0;
  for (let i = 0; i < 7; i++) {
    const n = Number(d[i]);
    if (i % 2 === 1) sum += n;
    else {
      const doubled = n * 2;
      sum += Math.floor(doubled / 10) + doubled % 10;
    }
  }
  const control = (10 - sum % 10) % 10;
  const letter = "JABCDEFGHI"[control];
  if ("KPQSNW".includes(v[0])) return v[8] === letter;
  if ("ABEH".includes(v[0])) return v[8] === String(control);
  return v[8] === String(control) || v[8] === letter;
}
var isValidGermanId = (raw) => /^((HR[AB]|GSR|PR|GNR)\d{1,6}[A-Z]{0,2}|DE\d{9}(\d{5})?)$/.test(alnum(raw));
var isValidCompanyNumber = (raw) => /^(\d{8}|[A-Z]{2}\d{6}|[A-Z]\d{7})$/.test(alnum(raw));
var r = (key, label) => ({ key, label });
var MARKETS = {
  FR: {
    code: "FR",
    language: "fr",
    locale: "fr-FR",
    localCurrency: "EUR",
    phonePrefix: "+33",
    identifier: {
      name: "SIRET",
      what: "Le num\xE9ro \xE0 14 chiffres de l'\xE9tablissement, sur l'extrait Kbis et les factures.",
      placeholder: "394 927 081 00114",
      clean: (raw) => digits(raw).slice(0, 14),
      isValid: (raw) => isValidSiret(raw),
      registry: { name: "Annuaire des Entreprises", url: "https://annuaire-entreprises.data.gouv.fr" },
      onlineCheck: true
    },
    legalForms: ["SAS", "SASU", "SARL", "EURL", "SA", "SNC", "EI", "Micro-entreprise", "Autre"],
    regions: [
      r("FR-ARA", "Auvergne-Rh\xF4ne-Alpes"),
      r("FR-BFC", "Bourgogne-Franche-Comt\xE9"),
      r("FR-BRE", "Bretagne"),
      r("FR-CVL", "Centre-Val de Loire"),
      r("FR-20R", "Corse"),
      r("FR-GES", "Grand Est"),
      r("FR-HDF", "Hauts-de-France"),
      r("FR-IDF", "\xCEle-de-France"),
      r("FR-NOR", "Normandie"),
      r("FR-NAQ", "Nouvelle-Aquitaine"),
      r("FR-OCC", "Occitanie"),
      r("FR-PDL", "Pays de la Loire"),
      r("FR-PAC", "Provence-Alpes-C\xF4te d'Azur")
    ],
    leaseName: "Bail commercial (3-6-9)",
    needsReview: []
  },
  ES: {
    code: "ES",
    language: "es",
    locale: "es-ES",
    localCurrency: "EUR",
    phonePrefix: "+34",
    identifier: {
      name: "NIF",
      what: "Le num\xE9ro d'identification fiscale (ancien CIF). Soci\xE9t\xE9 : une lettre, sept chiffres et un caract\xE8re de contr\xF4le. Ind\xE9pendant (aut\xF3nomo) : huit chiffres et une lettre.",
      placeholder: "B12345674",
      clean: (raw) => alnum(raw).slice(0, 9),
      isValid: isValidNif,
      registry: { name: "Registro Mercantil (Colegio de Registradores)", url: "https://sede.registradores.org" },
      onlineCheck: false
    },
    legalForms: ["S.L.", "S.L.U.", "S.A.", "Aut\xF3nomo", "Sociedad Cooperativa", "Comunidad de Bienes", "Otra"],
    regions: [
      r("ES-AN", "Andaluc\xEDa"),
      r("ES-AR", "Arag\xF3n"),
      r("ES-AS", "Asturias"),
      r("ES-IB", "Illes Balears"),
      r("ES-CN", "Canarias"),
      r("ES-CB", "Cantabria"),
      r("ES-CM", "Castilla-La Mancha"),
      r("ES-CL", "Castilla y Le\xF3n"),
      r("ES-CT", "Catalu\xF1a"),
      r("ES-VC", "Comunitat Valenciana"),
      r("ES-EX", "Extremadura"),
      r("ES-GA", "Galicia"),
      r("ES-RI", "La Rioja"),
      r("ES-MD", "Comunidad de Madrid"),
      r("ES-MC", "Regi\xF3n de Murcia"),
      r("ES-NC", "Navarra"),
      r("ES-PV", "Pa\xEDs Vasco"),
      r("ES-CE", "Ceuta"),
      r("ES-ML", "Melilla")
    ],
    leaseName: "Contrato de arrendamiento de local de negocio",
    needsReview: ["Format du NIF : les NIF de personnes commen\xE7ant par K, L ou M ne sont pas accept\xE9s.", "Un aut\xF3nomo ou une comunidad de bienes n'est en g\xE9n\xE9ral pas inscrit au Registro Mercantil : il ne peut pas y \xEAtre v\xE9rifi\xE9.", "Acc\xE8s en ligne au Registro Mercantil pour v\xE9rifier une entreprise."]
  },
  PT: {
    code: "PT",
    language: "pt",
    locale: "pt-PT",
    localCurrency: "EUR",
    phonePrefix: "+351",
    identifier: {
      name: "NIPC",
      what: "Le num\xE9ro d'identification de la personne morale (ou le NIF d'un ind\xE9pendant) : 9 chiffres.",
      placeholder: "501 234 567",
      clean: (raw) => digits(raw).slice(0, 9),
      isValid: isValidNipc,
      registry: { name: "Registo Comercial (gov.pt, Empresa Online)", url: "https://www.gov.pt/servicos/consultar-a-certidao-permanente-de-registo-comercial" },
      onlineCheck: false
    },
    legalForms: ["Lda.", "Unipessoal Lda.", "S.A.", "Empres\xE1rio em Nome Individual", "Cooperativa", "Outra"],
    regions: [
      r("PT-01", "Aveiro"),
      r("PT-02", "Beja"),
      r("PT-03", "Braga"),
      r("PT-04", "Bragan\xE7a"),
      r("PT-05", "Castelo Branco"),
      r("PT-06", "Coimbra"),
      r("PT-07", "\xC9vora"),
      r("PT-08", "Faro"),
      r("PT-09", "Guarda"),
      r("PT-10", "Leiria"),
      r("PT-11", "Lisboa"),
      r("PT-12", "Portalegre"),
      r("PT-13", "Porto"),
      r("PT-14", "Santar\xE9m"),
      r("PT-15", "Set\xFAbal"),
      r("PT-16", "Viana do Castelo"),
      r("PT-17", "Vila Real"),
      r("PT-18", "Viseu"),
      r("PT-20", "A\xE7ores"),
      r("PT-30", "Madeira")
    ],
    leaseName: "Contrato de arrendamento comercial",
    needsReview: ["Acc\xE8s en ligne au registre du commerce pour v\xE9rifier une entreprise."]
  },
  DE: {
    code: "DE",
    language: "de",
    locale: "de-DE",
    localCurrency: "EUR",
    phonePrefix: "+49",
    identifier: {
      name: "Handelsregisternummer",
      what: "Le num\xE9ro au registre du commerce (HRB ou HRA suivi de chiffres). Une entreprise non inscrite donne son num\xE9ro de TVA (USt-IdNr., DE + 9 chiffres) ou son identifiant \xE9conomique (W-IdNr.).",
      placeholder: "HRB 123456",
      clean: (raw) => (raw || "").toUpperCase().replace(/[^A-Z0-9 ]/g, "").replace(/\s+/g, " ").trim().slice(0, 20),
      isValid: isValidGermanId,
      registry: { name: "Handelsregister", url: "https://www.handelsregister.de" },
      onlineCheck: false
    },
    legalForms: ["GmbH", "UG (haftungsbeschr\xE4nkt)", "GmbH & Co. KG", "AG", "OHG", "KG", "e.K.", "Einzelunternehmen", "GbR", "Sonstige"],
    regions: [
      r("DE-BW", "Baden-W\xFCrttemberg"),
      r("DE-BY", "Bayern"),
      r("DE-BE", "Berlin"),
      r("DE-BB", "Brandenburg"),
      r("DE-HB", "Bremen"),
      r("DE-HH", "Hamburg"),
      r("DE-HE", "Hessen"),
      r("DE-MV", "Mecklenburg-Vorpommern"),
      r("DE-NI", "Niedersachsen"),
      r("DE-NW", "Nordrhein-Westfalen"),
      r("DE-RP", "Rheinland-Pfalz"),
      r("DE-SL", "Saarland"),
      r("DE-SN", "Sachsen"),
      r("DE-ST", "Sachsen-Anhalt"),
      r("DE-SH", "Schleswig-Holstein"),
      r("DE-TH", "Th\xFCringen")
    ],
    leaseName: "Gewerbemietvertrag",
    needsReview: ["Le num\xE9ro de registre seul n'identifie pas l'entreprise : il faut aussi le tribunal (Amtsgericht). \xC0 ajouter si la v\xE9rification devient obligatoire.", "Identifiant \xE0 demander aux entreprises individuelles non inscrites."]
  },
  IT: {
    code: "IT",
    language: "it",
    locale: "it-IT",
    localCurrency: "EUR",
    phonePrefix: "+39",
    identifier: {
      name: "Partita IVA",
      what: "Le num\xE9ro de TVA de l'entreprise : 11 chiffres.",
      placeholder: "01234567890",
      clean: (raw) => digits(raw).slice(0, 11),
      isValid: isValidPartitaIva,
      registry: { name: "Registro Imprese", url: "https://www.registroimprese.it" },
      onlineCheck: false
    },
    legalForms: ["S.r.l.", "S.r.l.s.", "S.p.A.", "S.n.c.", "S.a.s.", "Ditta individuale", "Societ\xE0 cooperativa", "Altra"],
    regions: [
      r("IT-65", "Abruzzo"),
      r("IT-77", "Basilicata"),
      r("IT-78", "Calabria"),
      r("IT-72", "Campania"),
      r("IT-45", "Emilia-Romagna"),
      r("IT-36", "Friuli-Venezia Giulia"),
      r("IT-62", "Lazio"),
      r("IT-42", "Liguria"),
      r("IT-25", "Lombardia"),
      r("IT-57", "Marche"),
      r("IT-67", "Molise"),
      r("IT-21", "Piemonte"),
      r("IT-75", "Puglia"),
      r("IT-88", "Sardegna"),
      r("IT-82", "Sicilia"),
      r("IT-52", "Toscana"),
      r("IT-32", "Trentino-Alto Adige/S\xFCdtirol"),
      r("IT-55", "Umbria"),
      r("IT-23", "Valle d'Aosta"),
      r("IT-34", "Veneto")
    ],
    leaseName: "Contratto di locazione commerciale",
    needsReview: ["Acc\xE8s en ligne au Registro Imprese pour v\xE9rifier une entreprise."]
  },
  GB: {
    code: "GB",
    language: "en",
    locale: "en-GB",
    localCurrency: "GBP",
    phonePrefix: "+44",
    identifier: {
      name: "Company number",
      what: "Le num\xE9ro d'immatriculation \xE0 Companies House : 8 chiffres, ou 2 lettres et 6 chiffres.",
      placeholder: "01234567",
      clean: (raw) => alnum(raw).slice(0, 8),
      isValid: isValidCompanyNumber,
      registry: { name: "Companies House", url: "https://find-and-update.company-information.service.gov.uk" },
      onlineCheck: false
    },
    legalForms: ["Private limited company (Ltd)", "Limited liability partnership (LLP)", "Sole trader", "Partnership", "Public limited company (PLC)", "Other"],
    regions: [r("GB-ENG", "England"), r("GB-SCT", "Scotland"), r("GB-WLS", "Wales"), r("GB-NIR", "Northern Ireland")],
    leaseName: "Commercial lease",
    needsReview: ["Identifiant \xE0 demander \xE0 un sole trader (non immatricul\xE9 \xE0 Companies House).", "Prix affich\xE9s en euros alors que la monnaie du pays est la livre sterling : d\xE9cision commerciale \xE0 prendre."]
  }
};
var isMarket = (code) => !!code && MARKET_CODES.includes(code.toUpperCase());
var LEGACY_FR_REGION = {
  idf: "FR-IDF",
  ara: "FR-ARA",
  paca: "FR-PAC",
  naq: "FR-NAQ",
  occ: "FR-OCC",
  hdf: "FR-HDF",
  ges: "FR-GES",
  pdl: "FR-PDL",
  bre: "FR-BRE",
  nor: "FR-NOR",
  bfc: "FR-BFC",
  cvl: "FR-CVL",
  cor: "FR-20R"
};
var LEGACY_FROM_ISO = Object.fromEntries(Object.entries(LEGACY_FR_REGION).map(([k, v]) => [v, k]));
var regionIso = (key) => LEGACY_FR_REGION[key] || key;
var legacyFrRegionKey = (iso) => LEGACY_FROM_ISO[regionIso(iso)];
var regionCountry = (key) => regionIso(key).slice(0, 2);
var REGION_LABELS = Object.fromEntries(
  MARKET_CODES.flatMap((c) => MARKETS[c].regions.map((reg) => [reg.key, reg.label]))
);
var marketRegionLabel = (key) => REGION_LABELS[regionIso(key)] || key;

// src/lib/countries.ts
var COUNTRY_CODES = [
  "AD",
  "AE",
  "AF",
  "AG",
  "AI",
  "AL",
  "AM",
  "AO",
  "AQ",
  "AR",
  "AS",
  "AT",
  "AU",
  "AW",
  "AX",
  "AZ",
  "BA",
  "BB",
  "BD",
  "BE",
  "BF",
  "BG",
  "BH",
  "BI",
  "BJ",
  "BL",
  "BM",
  "BN",
  "BO",
  "BQ",
  "BR",
  "BS",
  "BT",
  "BV",
  "BW",
  "BY",
  "BZ",
  "CA",
  "CC",
  "CD",
  "CF",
  "CG",
  "CH",
  "CI",
  "CK",
  "CL",
  "CM",
  "CN",
  "CO",
  "CR",
  "CU",
  "CV",
  "CW",
  "CX",
  "CY",
  "CZ",
  "DE",
  "DJ",
  "DK",
  "DM",
  "DO",
  "DZ",
  "EC",
  "EE",
  "EG",
  "EH",
  "ER",
  "ES",
  "ET",
  "FI",
  "FJ",
  "FK",
  "FM",
  "FO",
  "FR",
  "GA",
  "GB",
  "GD",
  "GE",
  "GF",
  "GG",
  "GH",
  "GI",
  "GL",
  "GM",
  "GN",
  "GP",
  "GQ",
  "GR",
  "GS",
  "GT",
  "GU",
  "GW",
  "GY",
  "HK",
  "HM",
  "HN",
  "HR",
  "HT",
  "HU",
  "ID",
  "IE",
  "IL",
  "IM",
  "IN",
  "IO",
  "IQ",
  "IR",
  "IS",
  "IT",
  "JE",
  "JM",
  "JO",
  "JP",
  "KE",
  "KG",
  "KH",
  "KI",
  "KM",
  "KN",
  "KP",
  "KR",
  "KW",
  "KY",
  "KZ",
  "LA",
  "LB",
  "LC",
  "LI",
  "LK",
  "LR",
  "LS",
  "LT",
  "LU",
  "LV",
  "LY",
  "MA",
  "MC",
  "MD",
  "ME",
  "MF",
  "MG",
  "MH",
  "MK",
  "ML",
  "MM",
  "MN",
  "MO",
  "MP",
  "MQ",
  "MR",
  "MS",
  "MT",
  "MU",
  "MV",
  "MW",
  "MX",
  "MY",
  "MZ",
  "NA",
  "NC",
  "NE",
  "NF",
  "NG",
  "NI",
  "NL",
  "NO",
  "NP",
  "NR",
  "NU",
  "NZ",
  "OM",
  "PA",
  "PE",
  "PF",
  "PG",
  "PH",
  "PK",
  "PL",
  "PM",
  "PN",
  "PR",
  "PS",
  "PT",
  "PW",
  "PY",
  "QA",
  "RE",
  "RO",
  "RS",
  "RU",
  "RW",
  "SA",
  "SB",
  "SC",
  "SD",
  "SE",
  "SG",
  "SH",
  "SI",
  "SJ",
  "SK",
  "SL",
  "SM",
  "SN",
  "SO",
  "SR",
  "SS",
  "ST",
  "SV",
  "SX",
  "SY",
  "SZ",
  "TC",
  "TD",
  "TF",
  "TG",
  "TH",
  "TJ",
  "TK",
  "TL",
  "TM",
  "TN",
  "TO",
  "TR",
  "TT",
  "TV",
  "TW",
  "TZ",
  "UA",
  "UG",
  "UM",
  "US",
  "UY",
  "UZ",
  "VA",
  "VC",
  "VE",
  "VG",
  "VI",
  "VN",
  "VU",
  "WF",
  "WS",
  "YE",
  "YT",
  "ZA",
  "ZM",
  "ZW"
];
var CODE_SET = new Set(COUNTRY_CODES);
var LEGACY_NAMES = {
  france: "FR",
  belgique: "BE",
  suisse: "CH",
  luxembourg: "LU",
  monaco: "MC",
  allemagne: "DE",
  espagne: "ES",
  italie: "IT",
  portugal: "PT",
  "pays-bas": "NL",
  "royaume-uni": "GB",
  irlande: "IE",
  canada: "CA",
  maroc: "MA",
  tunisie: "TN",
  algerie: "DZ",
  "etats-unis": "US",
  usa: "US",
  uk: "GB",
  senegal: "SN",
  "cote d'ivoire": "CI",
  belgium: "BE",
  switzerland: "CH",
  germany: "DE",
  spain: "ES",
  italy: "IT",
  netherlands: "NL",
  "united kingdom": "GB",
  ireland: "IE",
  morocco: "MA",
  tunisia: "TN",
  "united states": "US"
};
var normalize = (s) => s.trim().toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "");
function canonicalCountry(value) {
  if (!value) return "";
  const upper = value.trim().toUpperCase();
  if (CODE_SET.has(upper)) return upper;
  return LEGACY_NAMES[normalize(value)] ?? "";
}
var NAME_LANGUAGES = ["fr", "en", "es", "it", "pt", "de"];
var nameLanguage = (lang) => {
  const code = (lang || "fr").slice(0, 2).toLowerCase();
  return NAME_LANGUAGES.includes(code) ? code : "fr";
};
var displayNames = /* @__PURE__ */ new Map();
function namesFor(lang) {
  const key = nameLanguage(lang);
  if (!displayNames.has(key)) {
    try {
      displayNames.set(key, new Intl.DisplayNames([key], { type: "region" }));
    } catch {
      displayNames.set(key, null);
    }
  }
  return displayNames.get(key) ?? null;
}
function countryLabel(value, lang = "fr") {
  if (!value) return "";
  const code = canonicalCountry(value);
  if (!code) return value;
  return namesFor(lang)?.of(code) ?? code;
}

// src/lib/geoRegions.ts
var FR_REGIONS = [
  { key: "idf", label: "\xCEle-de-France", keywords: ["paris", "\xEEle-de-france", "ile-de-france", "versailles", "nanterre", "cr\xE9teil", "creteil", "boulogne", "neuilly", "75", "77", "78", "91", "92", "93", "94", "95"] },
  { key: "ara", label: "Auvergne-Rh\xF4ne-Alpes", keywords: ["lyon", "grenoble", "saint-\xE9tienne", "saint-etienne", "clermont", "annecy", "chamb\xE9ry", "chambery", "rh\xF4ne", "rhone", "is\xE8re", "isere", "69", "38", "42", "63", "74", "73", "01", "07", "26", "15", "43", "03"] },
  { key: "paca", label: "Provence-Alpes-C\xF4te d'Azur", keywords: ["marseille", "nice", "toulon", "aix", "cannes", "avignon", "provence", "var", "bouches-du-rh\xF4ne", "bouches-du-rhone", "13", "06", "83", "84", "04", "05"] },
  { key: "naq", label: "Nouvelle-Aquitaine", keywords: ["bordeaux", "limoges", "poitiers", "pau", "la rochelle", "gironde", "33", "87", "86", "64", "17", "16", "19", "23", "24", "40", "47", "79"] },
  { key: "occ", label: "Occitanie", keywords: ["toulouse", "montpellier", "n\xEEmes", "nimes", "perpignan", "h\xE9rault", "herault", "31", "34", "30", "66", "11", "09", "12", "32", "46", "48", "65", "81", "82"] },
  { key: "hdf", label: "Hauts-de-France", keywords: ["lille", "amiens", "roubaix", "tourcoing", "dunkerque", "nord", "pas-de-calais", "59", "62", "80", "02", "60"] },
  { key: "ges", label: "Grand Est", keywords: ["strasbourg", "reims", "metz", "nancy", "mulhouse", "alsace", "lorraine", "67", "68", "57", "54", "51", "08", "10", "52", "55", "88"] },
  { key: "pdl", label: "Pays de la Loire", keywords: ["nantes", "angers", "le mans", "loire-atlantique", "vend\xE9e", "vendee", "44", "49", "53", "72", "85"] },
  { key: "bre", label: "Bretagne", keywords: ["rennes", "brest", "quimper", "lorient", "vannes", "bretagne", "finist\xE8re", "finistere", "morbihan", "35", "29", "22", "56"] },
  { key: "nor", label: "Normandie", keywords: ["rouen", "caen", "le havre", "cherbourg", "normandie", "76", "14", "27", "50", "61"] },
  { key: "bfc", label: "Bourgogne-Franche-Comt\xE9", keywords: ["dijon", "besan\xE7on", "besancon", "21", "25", "58", "71", "89", "70", "39", "90"] },
  { key: "cvl", label: "Centre-Val de Loire", keywords: ["orl\xE9ans", "orleans", "tours", "bourges", "blois", "chartres", "45", "37", "18", "41", "28", "36"] },
  { key: "cor", label: "Corse", keywords: ["ajaccio", "bastia", "corse", "2a", "2b"] }
];
var BY_KEY = Object.fromEntries(FR_REGIONS.map((r2) => [r2.key, r2]));
var ALL_REGION_ISO = new Set(MARKET_CODES.flatMap((c) => MARKETS[c].regions.map((r2) => r2.key)));
var isCountryKey = (key) => !!key && /^[A-Z]{2}$/.test(key) && isMarket(key);
var isRegionKey = (key) => !!key && ALL_REGION_ISO.has(regionIso(key));
var regionStoreKey = (key) => legacyFrRegionKey(key) || regionIso(key);
function regionLabel(key, lang = "fr") {
  if (BY_KEY[key]) return BY_KEY[key].label;
  if (isCountryKey(key)) return countryLabel(key, lang);
  return marketRegionLabel(key);
}
function addressInFrRegion(keywords, address, postalCode) {
  const text = `${address || ""} ${postalCode || ""}`.toLowerCase();
  const codes = text.match(/(?<!\d)\d{5}(?!\d)/g);
  if (codes) {
    const cp = codes[codes.length - 1];
    const dep = cp.startsWith("20") ? Number(cp) < 20200 ? "2a" : "2b" : cp.slice(0, 2);
    return keywords.includes(dep);
  }
  return keywords.some((kw) => {
    if (/^\d/.test(kw)) return false;
    const escaped = kw.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    return new RegExp(`(^|[^a-z\xE0-\xFF])${escaped}([^a-z\xE0-\xFF]|$)`).test(text);
  });
}
var listingCountry = (listing) => (listing?.country || "FR").trim().toUpperCase();
function listingInRegion(listing, key) {
  if (!listing || !isRegionKey(key)) return false;
  const iso = regionIso(key);
  if (listingCountry(listing) !== regionCountry(iso)) return false;
  const own = (listing.region || "").trim();
  if (own) return regionIso(own) === iso || regionIso(own.toUpperCase()) === iso;
  const legacy = legacyFrRegionKey(iso);
  if (!legacy) return false;
  return addressInFrRegion(BY_KEY[legacy].keywords, listing.address, listing.postal_code);
}
function matchGeo(listing, zone) {
  const countries = (zone.countries || []).map((c) => c.toUpperCase());
  const regions = (zone.regions || []).filter(isRegionKey);
  if (!countries.length && !(zone.regions || []).length) return true;
  const country = listingCountry(listing);
  const own = regions.filter((k) => regionCountry(k) === country);
  if (own.length) return own.some((k) => listingInRegion(listing, k));
  return countries.includes(country);
}

// src/lib/industries.ts
var INDUSTRIES = [
  "Automotive Sales / Maintenance",
  "Web Agency / SEO",
  "Staffing Agency",
  "Communication Agency",
  "Modeling Agency",
  "Security Agency",
  "Travel Agency",
  "Real Estate Agency",
  "Matchmaking Agency",
  "Pet Food",
  "General Grocery",
  "Ambulance Services",
  "Landscaping",
  "Pet Store",
  "Events / Entertainment",
  "Antique Dealer",
  "Beekeeping",
  "Gunsmith",
  "Craftsmanship",
  "Elevator Services",
  "Insurance",
  "Driving School",
  "Bar",
  "Hookah Lounge",
  "Cocktail Bar",
  "Juice Bar",
  "Nail Salon",
  "Salad Bar",
  "Teeth Whitening",
  "Wine Bar",
  "Construction / Civil Engineering",
  "Bazaar",
  "Jewelry / Watchmaking",
  "Ticketing",
  "Biscuit Factory",
  "Laundry",
  "Butcher Shop",
  "Horse Meat Butcher",
  "Butcher-Delicatessen",
  "Bakery",
  "Bakery-Pastry",
  "Bowling",
  "Brasserie",
  "Craft Brewery",
  "DIY Store",
  "Second-hand Dealer",
  "Engineering Office",
  "Architecture Firm",
  "Law Firm",
  "Accounting Firm",
  "Consulting Firm",
  "Recruitment Firm",
  "Dental Clinic",
  "Nursing Clinic",
  "Medical Clinic",
  "Paramedical Clinic",
  "Veterinary Clinic",
  "Cafeteria",
  "Motorhome Sales/Rental",
  "Camping",
  "Body Shop",
  "Car Scrapyard",
  "Beer Cellar",
  "Cigar Cellar",
  "Wine Cellar",
  "Auto Center",
  "Call Center",
  "Hearing Aid Center",
  "Weight Loss Center",
  "Tanning Salon",
  "Technical Inspection",
  "Training Center",
  "Thalassotherapy Center",
  "Equestrian Center",
  "Ceramics",
  "Guest House",
  "Delicatessen",
  "Deli-Catering",
  "Carpentry",
  "Boilermaking",
  "Heating Engineer",
  "Shoe Store",
  "Chocolate Shop",
  "E-cigarettes (CBD)",
  "Cinema",
  "Aesthetic Clinic",
  "Coaching",
  "Hairdressing",
  "Home Hairdressing",
  "Afro Hair",
  "Barber Shop",
  "Sports Goods",
  "Wholesale",
  "Fair Trade",
  "Car Dealer",
  "Motorcycle Dealer",
  "Concierge Service",
  "Confectionery",
  "Shoe Repair",
  "Cosmetics",
  "Brokerage",
  "Roofing",
  "Coworking",
  "Daycare",
  "Creperie",
  "Watercress Farm",
  "Kitchen Designer",
  "Cybercafe",
  "IT Repair",
  "Pest Control",
  "Dermatology",
  "Interior Design",
  "Dietetics",
  "Nightclub / Club",
  "Dry Cleaning",
  "Drugstore",
  "E-commerce",
  "E-learning",
  "Cabinetmaking",
  "Lighting",
  "Dance School",
  "Language School",
  "Music School",
  "Publishing",
  "Electricity",
  "Livestock Farming",
  "Packaging",
  "Renewable Energy",
  "Grocery Store",
  "Late-night Grocery",
  "Fine Foods",
  "Spices / Condiments",
  "Home Equipment",
  "Medical Equipment",
  "Leisure Space",
  "Storage Space",
  "Aesthetics",
  "Accounting Expert",
  "Real Estate Appraisal",
  "Materials Extraction",
  "Furniture Manufacturing",
  "Fast Food",
  "Ironwork",
  "Florist",
  "Embroidery / Printing",
  "Food Truck",
  "Drilling",
  "Professional Training",
  "Chippy",
  "Cheese Shop",
  "Fruits and Vegetables",
  "Funeral Home",
  "Art Gallery",
  "Car Garage",
  "Motorcycle Garage",
  "Childcare",
  "Security Services",
  "G\xEEte",
  "Ice Cream Parlor",
  "Golf",
  "Engraver",
  "Herbalism",
  "Holography",
  "Hotel",
  "Boutique Hotel",
  "Hotel-Restaurant",
  "Oyster Farm",
  "Printing",
  "IT Sales/Repair",
  "Engineering",
  "Professional Integration",
  "Thermal Installation",
  "Beauty Institute",
  "Massage Institute",
  "Spa",
  "Insulation",
  "Garden Center",
  "Video Games",
  "Toys",
  "Fruit Juice / Smoothies",
  "Kebab",
  "Physio / Osteopathy",
  "Kiosk",
  "Analysis Laboratory",
  "Laundromat",
  "Bookstore",
  "Lingerie",
  "Bedding",
  "Delivery",
  "Equipment Rental",
  "Boat Rental",
  "Bicycle Rental",
  "Vehicle Rental",
  "Video/Game Rental",
  "Logistics",
  "Eyewear",
  "Masonry",
  "Home Support",
  "Manicure",
  "Market Gardening",
  "Marble Work",
  "Property Dealer",
  "Leather Goods",
  "Massage",
  "Agricultural Equipment",
  "Hardware",
  "Building Materials",
  "Precision Mechanics",
  "Joinery",
  "Metalwork",
  "Haberdashery",
  "Micro-daycare",
  "Glasswork",
  "Modeling",
  "Motorcycle School",
  "Museum",
  "Music Hall",
  "Boating",
  "Cleaning / Maintenance",
  "Industrial Cleaning",
  "Notary",
  "Optician",
  "Goldsmith",
  "Event Planning",
  "Orthopedics",
  "Shellfish Farming",
  "Stationery",
  "Parapharmacy",
  "Amusement Park",
  "Leisure Park",
  "Zoo",
  "Perfumery",
  "Pastry",
  "Chiropody",
  "Painting",
  "Animal Pension",
  "Nursery",
  "Pharmacy",
  "Photographer",
  "Fish Farming",
  "Pool Construction",
  "Pizzeria",
  "Plastering",
  "Plumbing",
  "Fish Market",
  "Poultry Farm",
  "Dry Cleaner",
  "Greengrocer",
  "Audiovisual Production",
  "Regional Products",
  "Prosthetics",
  "Children's Wear",
  "Women's Wear",
  "Men's Wear",
  "Psychoanalyst",
  "Psychologist",
  "Pub",
  "Hardware Store",
  "Metal Recovery",
  "Recycling",
  "Renovation",
  "Car Repair",
  "Ironing",
  "Reprography",
  "Collective Catering",
  "Corporate Catering",
  "Fast Food Restaurant",
  "Restaurant",
  "Asian Restaurant",
  "Beach Restaurant",
  "Gastronomic Restaurant",
  "Italian Restaurant",
  "Oriental Restaurant",
  "Panoramic Restaurant",
  "Pizzeria Restaurant",
  "Traditional Restaurant",
  "Tailoring",
  "Flooring",
  "Rotisserie",
  "Arcade",
  "Climbing Gym",
  "Concert Hall",
  "Reception Hall",
  "Sports / Fitness Club",
  "Hair Salon",
  "Massage Salon",
  "Tea Room",
  "Sandwich Shop",
  "Soap Making",
  "Sawmill",
  "Screen Printing",
  "Greenhouse",
  "Personal Services",
  "Business Services",
  "Locksmith",
  "Sex Shop",
  "Snack",
  "Discount Store",
  "Sophrology",
  "Welding",
  "Tutoring",
  "Souvenirs",
  "Gas Station",
  "Recording Studio",
  "Tattoo Studio",
  "Convenience Store",
  "Supermarket",
  "Surveillance / Security",
  "Tobacco",
  "Tobacco-Lotto",
  "Tobacco-Press",
  "Stone Cutting",
  "Tannery",
  "Tapestry",
  "Tattoo / Piercing",
  "Dyeing",
  "Telecommunications",
  "Telephony",
  "Tennis",
  "Theater",
  "Thermal Baths",
  "Grooming",
  "Topography",
  "Roasting",
  "Tractor Sales",
  "Translation",
  "Catering",
  "Goods Transport",
  "Passenger Transport",
  "Express Transport",
  "Public Works",
  "Tripe Shop",
  "Barter",
  "Workwear",
  "Video Club",
  "Vineyard",
  "Viticulture",
  "Glassware",
  "Poultry Dealer",
  "Webdesign",
  "Yoga",
  // Secteurs larges (issus des anciennes catégories de projets) : une seule liste pour tout le site
  "Tech / AI",
  "Agriculture",
  "Healthcare",
  "Education",
  "Finance",
  "Industry / Manufacturing",
  "Retail",
  "Fashion / Textile",
  "Beauty / Wellness",
  "Sport / Leisure",
  "Tourism / Hospitality",
  "Culture / Art",
  "Media / Communication",
  "Real Estate",
  "Transport",
  "Energy",
  "Environment",
  "Services",
  "Automotive",
  "Other"
].sort((a, b) => a.localeCompare(b));
var LEGACY_PROJECT_CATEGORIES = {
  "Tech & IA": "Tech / AI",
  "Agriculture": "Agriculture",
  "Sant\xE9": "Healthcare",
  "\xC9ducation": "Education",
  "Finance": "Finance",
  "Industrie": "Industry / Manufacturing",
  "Commerce": "Retail",
  "Restauration": "Restaurant",
  "Artisanat": "Craftsmanship",
  "Mode & Textile": "Fashion / Textile",
  "Beaut\xE9 & Bien-\xEAtre": "Beauty / Wellness",
  "Sport & Loisirs": "Sport / Leisure",
  "Tourisme & H\xF4tellerie": "Tourism / Hospitality",
  "Culture & Art": "Culture / Art",
  "M\xE9dias & Communication": "Media / Communication",
  "BTP & Construction": "Construction / Civil Engineering",
  "Immobilier": "Real Estate",
  "Transport": "Transport",
  "\xC9nergie": "Energy",
  "Environnement": "Environment",
  "Services": "Services",
  "Automobile": "Automotive",
  "Autre": "Other"
};
function canonicalIndustry(value) {
  if (!value) return "";
  return LEGACY_PROJECT_CATEGORIES[value] ?? value;
}

// src/lib/sectorFamilies.ts
var SECTOR_FAMILIES = {
  restauration: [
    "Restaurant",
    "Asian Restaurant",
    "Beach Restaurant",
    "Gastronomic Restaurant",
    "Italian Restaurant",
    "Oriental Restaurant",
    "Panoramic Restaurant",
    "Pizzeria Restaurant",
    "Traditional Restaurant",
    "Fast Food Restaurant",
    "Fast Food",
    "Brasserie",
    "Pizzeria",
    "Kebab",
    "Snack",
    "Sandwich Shop",
    "Creperie",
    "Food Truck",
    "Catering",
    "Deli-Catering",
    "Collective Catering",
    "Corporate Catering",
    "Cafeteria",
    "Tea Room",
    "Salad Bar",
    "Chippy",
    "Rotisserie",
    "Ice Cream Parlor",
    "Fruit Juice / Smoothies",
    "Juice Bar"
  ],
  bars: [
    "Bar",
    "Cocktail Bar",
    "Wine Bar",
    "Pub",
    "Hookah Lounge",
    "Nightclub / Club",
    "Tobacco",
    "Tobacco-Lotto",
    "Tobacco-Press",
    "Kiosk",
    "Cigar Cellar",
    "E-cigarettes (CBD)",
    "Cybercafe"
  ],
  alimentation: [
    "Bakery",
    "Bakery-Pastry",
    "Pastry",
    "Butcher Shop",
    "Butcher-Delicatessen",
    "Horse Meat Butcher",
    "Tripe Shop",
    "Cheese Shop",
    "Chocolate Shop",
    "Confectionery",
    "Delicatessen",
    "Fine Foods",
    "Fish Market",
    "Fruits and Vegetables",
    "Greengrocer",
    "Grocery Store",
    "General Grocery",
    "Late-night Grocery",
    "Convenience Store",
    "Supermarket",
    "Regional Products",
    "Spices / Condiments",
    "Wine Cellar",
    "Beer Cellar",
    "Roasting",
    "Biscuit Factory",
    "Poultry Dealer",
    "Craft Brewery",
    "Fair Trade"
  ],
  hotellerie: [
    "Hotel",
    "Boutique Hotel",
    "Hotel-Restaurant",
    "Guest House",
    "G\xEEte",
    "Camping",
    "Travel Agency",
    "Tourism / Hospitality",
    "Thermal Baths",
    "Thalassotherapy Center",
    "Reception Hall"
  ],
  beaute: [
    "Hair Salon",
    "Hairdressing",
    "Home Hairdressing",
    "Afro Hair",
    "Barber Shop",
    "Beauty Institute",
    "Aesthetics",
    "Nail Salon",
    "Manicure",
    "Massage",
    "Massage Institute",
    "Massage Salon",
    "Spa",
    "Tanning Salon",
    "Teeth Whitening",
    "Weight Loss Center",
    "Tattoo / Piercing",
    "Tattoo Studio",
    "Cosmetics",
    "Perfumery",
    "Beauty / Wellness",
    "Sophrology",
    "Yoga",
    "Soap Making",
    "Herbalism"
  ],
  sante: [
    "Pharmacy",
    "Parapharmacy",
    "Drugstore",
    "Dental Clinic",
    "Medical Clinic",
    "Nursing Clinic",
    "Paramedical Clinic",
    "Aesthetic Clinic",
    "Veterinary Clinic",
    "Dermatology",
    "Dietetics",
    "Physio / Osteopathy",
    "Chiropody",
    "Orthopedics",
    "Prosthetics",
    "Optician",
    "Eyewear",
    "Hearing Aid Center",
    "Analysis Laboratory",
    "Medical Equipment",
    "Ambulance Services",
    "Psychologist",
    "Psychoanalyst",
    "Healthcare"
  ],
  automobile: [
    "Car Garage",
    "Car Repair",
    "Body Shop",
    "Auto Center",
    "Car Dealer",
    "Car Scrapyard",
    "Automotive Sales / Maintenance",
    "Automotive",
    "Motorcycle Garage",
    "Motorcycle Dealer",
    "Motorhome Sales/Rental",
    "Vehicle Rental",
    "Technical Inspection",
    "Gas Station",
    "Driving School",
    "Motorcycle School",
    "Tractor Sales",
    "Agricultural Equipment",
    "Boating",
    "Boat Rental"
  ],
  batiment: [
    "Construction / Civil Engineering",
    "Public Works",
    "Masonry",
    "Plumbing",
    "Electricity",
    "Painting",
    "Plastering",
    "Roofing",
    "Carpentry",
    "Joinery",
    "Flooring",
    "Insulation",
    "Renovation",
    "Heating Engineer",
    "Thermal Installation",
    "Pool Construction",
    "Landscaping",
    "Locksmith",
    "Kitchen Designer",
    "Interior Design",
    "Building Materials",
    "Marble Work",
    "Stone Cutting",
    "Glasswork",
    "Elevator Services",
    "Drilling",
    "Topography",
    "Architecture Firm",
    "Engineering Office"
  ],
  industrie: [
    "Industry / Manufacturing",
    "Metalwork",
    "Ironwork",
    "Boilermaking",
    "Welding",
    "Precision Mechanics",
    "Furniture Manufacturing",
    "Cabinetmaking",
    "Sawmill",
    "Packaging",
    "Printing",
    "Reprography",
    "Screen Printing",
    "Embroidery / Printing",
    "Engraver",
    "Tannery",
    "Dyeing",
    "Materials Extraction",
    "Engineering",
    "Craftsmanship",
    "Ceramics",
    "Glassware",
    "Goldsmith",
    "Tapestry",
    "Holography",
    "Lighting",
    "Gunsmith"
  ],
  commerce: [
    "Retail",
    "Bazaar",
    "Discount Store",
    "DIY Store",
    "Hardware",
    "Hardware Store",
    "Home Equipment",
    "Bedding",
    "Bookstore",
    "Stationery",
    "Toys",
    "Video Games",
    "Video Club",
    "Video/Game Rental",
    "Souvenirs",
    "Florist",
    "Garden Center",
    "Pet Store",
    "Pet Food",
    "Jewelry / Watchmaking",
    "Antique Dealer",
    "Second-hand Dealer",
    "Barter",
    "Sports Goods",
    "Telephony",
    "IT Sales/Repair",
    "IT Repair",
    "Sex Shop",
    "Wholesale",
    "E-commerce",
    "Art Gallery"
  ],
  mode: [
    "Fashion / Textile",
    "Women's Wear",
    "Men's Wear",
    "Children's Wear",
    "Lingerie",
    "Workwear",
    "Shoe Store",
    "Shoe Repair",
    "Leather Goods",
    "Haberdashery",
    "Tailoring",
    "Modeling",
    "Modeling Agency"
  ],
  numerique: [
    "Tech / AI",
    "Web Agency / SEO",
    "Webdesign",
    "E-learning",
    "Telecommunications",
    "Call Center",
    "Communication Agency",
    "Media / Communication",
    "Audiovisual Production",
    "Recording Studio",
    "Publishing",
    "Photographer",
    "Translation"
  ],
  conseil: [
    "Accounting Expert",
    "Accounting Firm",
    "Law Firm",
    "Notary",
    "Consulting Firm",
    "Recruitment Firm",
    "Staffing Agency",
    "Insurance",
    "Brokerage",
    "Finance",
    "Business Services",
    "Services",
    "Coworking",
    "Real Estate",
    "Real Estate Agency",
    "Real Estate Appraisal",
    "Property Dealer",
    "Storage Space",
    "Security Agency",
    "Security Services",
    "Surveillance / Security",
    "Professional Integration"
  ],
  formation: [
    "Education",
    "Professional Training",
    "Training Center",
    "Tutoring",
    "Language School",
    "Music School",
    "Dance School",
    "Coaching",
    "Daycare",
    "Micro-daycare",
    "Childcare",
    "Nursery"
  ],
  loisirs: [
    "Sport / Leisure",
    "Sports / Fitness Club",
    "Climbing Gym",
    "Tennis",
    "Golf",
    "Bowling",
    "Arcade",
    "Amusement Park",
    "Leisure Park",
    "Leisure Space",
    "Zoo",
    "Equestrian Center",
    "Cinema",
    "Theater",
    "Concert Hall",
    "Music Hall",
    "Museum",
    "Culture / Art",
    "Events / Entertainment",
    "Event Planning",
    "Ticketing",
    "Bicycle Rental",
    "Equipment Rental"
  ],
  services_personne: [
    "Personal Services",
    "Home Support",
    "Concierge Service",
    "Cleaning / Maintenance",
    "Industrial Cleaning",
    "Laundry",
    "Laundromat",
    "Dry Cleaner",
    "Dry Cleaning",
    "Ironing",
    "Pest Control",
    "Funeral Home",
    "Matchmaking Agency",
    "Grooming",
    "Animal Pension"
  ],
  agriculture: [
    "Agriculture",
    "Livestock Farming",
    "Poultry Farm",
    "Fish Farming",
    "Oyster Farm",
    "Shellfish Farming",
    "Market Gardening",
    "Greenhouse",
    "Watercress Farm",
    "Beekeeping",
    "Vineyard",
    "Viticulture"
  ],
  transport: [
    "Transport",
    "Goods Transport",
    "Passenger Transport",
    "Express Transport",
    "Delivery",
    "Logistics"
  ],
  energie: [
    "Energy",
    "Renewable Energy",
    "Environment",
    "Recycling",
    "Metal Recovery"
  ],
  autre: ["Other"]
};
var BROAD_SECTORS = /* @__PURE__ */ new Set([
  "Tech / AI",
  "Agriculture",
  "Healthcare",
  "Education",
  "Industry / Manufacturing",
  "Retail",
  "Fashion / Textile",
  "Beauty / Wellness",
  "Sport / Leisure",
  "Tourism / Hospitality",
  "Culture / Art",
  "Media / Communication",
  "Transport",
  "Energy",
  "Environment",
  "Automotive",
  "Restaurant"
]);
var NEIGHBOURS = [
  ["restauration", "bars"],
  ["restauration", "alimentation"],
  ["restauration", "hotellerie"],
  ["bars", "hotellerie"],
  ["beaute", "sante"],
  ["commerce", "mode"],
  ["batiment", "industrie"],
  ["numerique", "conseil"],
  ["formation", "conseil"],
  ["loisirs", "hotellerie"],
  ["transport", "automobile"],
  ["agriculture", "alimentation"],
  ["energie", "batiment"],
  ["services_personne", "beaute"]
];
var FAMILY_OF = /* @__PURE__ */ new Map();
for (const [family, list] of Object.entries(SECTOR_FAMILIES)) {
  for (const industry of list) FAMILY_OF.set(industry, family);
}
var sectorFamily = (industry) => industry && FAMILY_OF.get(industry) || null;
var areNeighbours = (a, b) => NEIGHBOURS.some(([x, y]) => x === a && y === b || x === b && y === a);
function sectorFit(listingIndustry, wanted) {
  if (!listingIndustry || wanted.length === 0) return "none";
  if (wanted.includes(listingIndustry)) return "exact";
  const family = sectorFamily(listingIndustry);
  if (!family || family === "autre") return "none";
  let best = "none";
  for (const w of wanted) {
    const wf = sectorFamily(w);
    if (!wf || wf === "autre") continue;
    if (wf === family) {
      if (BROAD_SECTORS.has(w)) return "exact";
      best = "family";
    } else if (best === "none" && areNeighbours(wf, family)) {
      best = "neighbour";
    }
  }
  return best;
}

// src/lib/matching.ts
var WEIGHTS = { sector: 35, zone: 25, price: 25, financing: 10, size: 5, team: 5, role: 5 };
var CORE = ["sector", "zone", "price"];
var MATCH_THRESHOLD = 75;
var OWN_FUNDS = { comfortable: 0.3, tight: 0.2, weak: 0.1 };
var num = (v) => {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
};
var SECTOR_POINTS = { exact: 1, family: 0.6, neighbour: 0.25, none: 0 };
function sectorCriterion(listing, c) {
  if (listing.industry && c.excludedIndustries?.length && sectorFit(listing.industry, c.excludedIndustries) === "exact") {
    return { key: "sector", status: "ko", points: 0, detail: "excluded" };
  }
  if (!c.industries?.length || !listing.industry) return { key: "sector", status: "unknown", points: 0 };
  const fit = sectorFit(listing.industry, c.industries);
  const status = fit === "exact" ? "ok" : fit === "none" ? "ko" : "close";
  return { key: "sector", status, points: SECTOR_POINTS[fit], detail: fit };
}
function zoneCriterion(listing, c) {
  const countries = c.countries || [];
  const regions = c.regions || [];
  if (countries.length === 0 && regions.length === 0) return { key: "zone", status: "unknown", points: 0 };
  const inZone = matchGeo(listing, { countries, regions });
  return { key: "zone", status: inZone ? "ok" : "ko", points: inZone ? 1 : 0, detail: regions.length ? "region" : "country" };
}
function priceCriterion(listing, c) {
  const price = num(listing.price);
  const min = num(c.budgetMin);
  const max = num(c.budgetMax);
  if (!price || !min && !max) return { key: "price", status: "unknown", points: 0 };
  if (price >= min && (!max || price <= max)) return { key: "price", status: "ok", points: 1 };
  if (max && price > max) {
    const over = price / max - 1;
    if (over <= 0.1) return { key: "price", status: "close", points: 0.5, detail: "above" };
    if (over <= 0.25) return { key: "price", status: "close", points: 0.2, detail: "above" };
    return { key: "price", status: "ko", points: 0, detail: "above" };
  }
  const ratio = price / min;
  if (ratio >= 0.7) return { key: "price", status: "close", points: 0.6, detail: "below" };
  if (ratio >= 0.4) return { key: "price", status: "close", points: 0.3, detail: "below" };
  return { key: "price", status: "ko", points: 0, detail: "below" };
}
function financingCriterion(listing, c) {
  const price = num(listing.price);
  const apport = num(c.apport);
  if (!price || !apport) return { key: "financing", status: "unknown", points: 0 };
  const share = apport / price;
  if (share >= OWN_FUNDS.comfortable) return { key: "financing", status: "ok", points: 1 };
  if (share >= OWN_FUNDS.tight) return { key: "financing", status: "close", points: 0.6 };
  if (share >= OWN_FUNDS.weak) return { key: "financing", status: "close", points: 0.25 };
  return { key: "financing", status: "ko", points: 0 };
}
function sizeCriterion(listing, c) {
  const revenue = num(listing.revenue_n1);
  const min = num(c.revenueMin);
  const max = num(c.revenueMax);
  if (!revenue || !min && !max) return { key: "size", status: "unknown", points: 0 };
  if (revenue >= min && (!max || revenue <= max)) return { key: "size", status: "ok", points: 1 };
  const near = max && revenue > max && revenue <= max * 1.5 || min && revenue < min && revenue >= min * 0.6;
  return near ? { key: "size", status: "close", points: 0.5, detail: revenue > max && max ? "above" : "below" } : { key: "size", status: "ko", points: 0, detail: max && revenue > max ? "above" : "below" };
}
function teamCriterion(listing, c) {
  const hasWish = c.teamMin !== null && c.teamMin !== void 0;
  if (!hasWish || listing.employees === null || listing.employees === void 0) return { key: "team", status: "unknown", points: 0 };
  const n = num(listing.employees);
  const min = num(c.teamMin);
  const max = c.teamMax === null || c.teamMax === void 0 ? Infinity : num(c.teamMax);
  if (n >= min && n <= max) return { key: "team", status: "ok", points: 1 };
  const gap = n > max ? n - max : min - n;
  const tolerance = Math.max(2, n > max ? max : Math.round(min * 0.5));
  return gap <= tolerance ? { key: "team", status: "close", points: 0.5, detail: n > max ? "above" : "below" } : { key: "team", status: "ko", points: 0, detail: n > max ? "above" : "below" };
}
var ROLE_FIT = {
  // entreprise qui tourne sans son dirigeant : convient à tous
  autonomous: { exploitant: 1, dirigeant: 1, investisseur: 1 },
  // entreprise familiale : il faut s'y impliquer
  family: { exploitant: 1, dirigeant: 0.5, investisseur: 0.5 },
  // entreprise qui repose sur son dirigeant : il faut y être tous les jours
  dependent: { exploitant: 1, dirigeant: 0.5, investisseur: 0 }
};
function roleCriterion(listing, c) {
  const fit = c.role && listing.management_type ? ROLE_FIT[listing.management_type]?.[c.role] : void 0;
  if (fit === void 0) return { key: "role", status: "unknown", points: 0 };
  return { key: "role", status: fit === 1 ? "ok" : fit === 0 ? "ko" : "close", points: fit };
}
function matchListing(listing, c) {
  const criteria = [
    sectorCriterion(listing, c),
    zoneCriterion(listing, c),
    priceCriterion(listing, c),
    financingCriterion(listing, c),
    sizeCriterion(listing, c),
    teamCriterion(listing, c),
    roleCriterion(listing, c)
  ];
  const known = criteria.filter((r2) => r2.status !== "unknown");
  const core = known.filter((r2) => CORE.includes(r2.key));
  if (core.length === 0 || core.some((r2) => r2.status === "ko")) {
    return { score: null, verdict: "none", criteria, compared: known.length };
  }
  if (core.length < 2) {
    return { score: null, verdict: "partial", criteria, compared: known.length };
  }
  const total = known.reduce((sum, r2) => sum + WEIGHTS[r2.key], 0);
  const got = known.reduce((sum, r2) => sum + WEIGHTS[r2.key] * r2.points, 0);
  const score = Math.round(got / total * 100);
  const allGood = known.every((r2) => r2.status !== "ko");
  const verdict = allGood && score >= MATCH_THRESHOLD ? "match" : "partial";
  return { score, verdict, criteria, compared: known.length };
}
var hasCriteria = (c) => (c.industries?.length || 0) + (c.countries?.length || 0) + (c.regions?.length || 0) > 0 || num(c.budgetMin) > 0 || num(c.budgetMax) > 0;

// src/lib/departments.ts
var DEPARTMENTS = [
  { code: "01", name: "Ain" },
  { code: "02", name: "Aisne" },
  { code: "03", name: "Allier" },
  { code: "04", name: "Alpes-de-Haute-Provence" },
  { code: "05", name: "Hautes-Alpes" },
  { code: "06", name: "Alpes-Maritimes" },
  { code: "07", name: "Ard\xE8che" },
  { code: "08", name: "Ardennes" },
  { code: "09", name: "Ari\xE8ge" },
  { code: "10", name: "Aube" },
  { code: "11", name: "Aude" },
  { code: "12", name: "Aveyron" },
  { code: "13", name: "Bouches-du-Rh\xF4ne" },
  { code: "14", name: "Calvados" },
  { code: "15", name: "Cantal" },
  { code: "16", name: "Charente" },
  { code: "17", name: "Charente-Maritime" },
  { code: "18", name: "Cher" },
  { code: "19", name: "Corr\xE8ze" },
  { code: "2A", name: "Corse-du-Sud" },
  { code: "2B", name: "Haute-Corse" },
  { code: "21", name: "C\xF4te-d'Or" },
  { code: "22", name: "C\xF4tes-d'Armor" },
  { code: "23", name: "Creuse" },
  { code: "24", name: "Dordogne" },
  { code: "25", name: "Doubs" },
  { code: "26", name: "Dr\xF4me" },
  { code: "27", name: "Eure" },
  { code: "28", name: "Eure-et-Loir" },
  { code: "29", name: "Finist\xE8re" },
  { code: "30", name: "Gard" },
  { code: "31", name: "Haute-Garonne" },
  { code: "32", name: "Gers" },
  { code: "33", name: "Gironde" },
  { code: "34", name: "H\xE9rault" },
  { code: "35", name: "Ille-et-Vilaine" },
  { code: "36", name: "Indre" },
  { code: "37", name: "Indre-et-Loire" },
  { code: "38", name: "Is\xE8re" },
  { code: "39", name: "Jura" },
  { code: "40", name: "Landes" },
  { code: "41", name: "Loir-et-Cher" },
  { code: "42", name: "Loire" },
  { code: "43", name: "Haute-Loire" },
  { code: "44", name: "Loire-Atlantique" },
  { code: "45", name: "Loiret" },
  { code: "46", name: "Lot" },
  { code: "47", name: "Lot-et-Garonne" },
  { code: "48", name: "Loz\xE8re" },
  { code: "49", name: "Maine-et-Loire" },
  { code: "50", name: "Manche" },
  { code: "51", name: "Marne" },
  { code: "52", name: "Haute-Marne" },
  { code: "53", name: "Mayenne" },
  { code: "54", name: "Meurthe-et-Moselle" },
  { code: "55", name: "Meuse" },
  { code: "56", name: "Morbihan" },
  { code: "57", name: "Moselle" },
  { code: "58", name: "Ni\xE8vre" },
  { code: "59", name: "Nord" },
  { code: "60", name: "Oise" },
  { code: "61", name: "Orne" },
  { code: "62", name: "Pas-de-Calais" },
  { code: "63", name: "Puy-de-D\xF4me" },
  { code: "64", name: "Pyr\xE9n\xE9es-Atlantiques" },
  { code: "65", name: "Hautes-Pyr\xE9n\xE9es" },
  { code: "66", name: "Pyr\xE9n\xE9es-Orientales" },
  { code: "67", name: "Bas-Rhin" },
  { code: "68", name: "Haut-Rhin" },
  { code: "69", name: "Rh\xF4ne" },
  { code: "70", name: "Haute-Sa\xF4ne" },
  { code: "71", name: "Sa\xF4ne-et-Loire" },
  { code: "72", name: "Sarthe" },
  { code: "73", name: "Savoie" },
  { code: "74", name: "Haute-Savoie" },
  { code: "75", name: "Paris" },
  { code: "76", name: "Seine-Maritime" },
  { code: "77", name: "Seine-et-Marne" },
  { code: "78", name: "Yvelines" },
  { code: "79", name: "Deux-S\xE8vres" },
  { code: "80", name: "Somme" },
  { code: "81", name: "Tarn" },
  { code: "82", name: "Tarn-et-Garonne" },
  { code: "83", name: "Var" },
  { code: "84", name: "Vaucluse" },
  { code: "85", name: "Vend\xE9e" },
  { code: "86", name: "Vienne" },
  { code: "87", name: "Haute-Vienne" },
  { code: "88", name: "Vosges" },
  { code: "89", name: "Yonne" },
  { code: "90", name: "Territoire de Belfort" },
  { code: "91", name: "Essonne" },
  { code: "92", name: "Hauts-de-Seine" },
  { code: "93", name: "Seine-Saint-Denis" },
  { code: "94", name: "Val-de-Marne" },
  { code: "95", name: "Val-d'Oise" },
  { code: "971", name: "Guadeloupe" },
  { code: "972", name: "Martinique" },
  { code: "973", name: "Guyane" },
  { code: "974", name: "La R\xE9union" },
  { code: "976", name: "Mayotte" }
];
var CODES = new Set(DEPARTMENTS.map((d) => d.code));
function canonicalDepartment(raw) {
  const v = (raw ?? "").trim().toUpperCase();
  if (!v) return "";
  if (CODES.has(v)) return v;
  if (/^\d$/.test(v) && CODES.has(`0${v}`)) return `0${v}`;
  return "";
}
function departmentName(code) {
  return DEPARTMENTS.find((d) => d.code === code)?.name ?? "";
}

// src/lib/ranges.ts
var AMOUNT_RANGES = [
  "< 100 k\u20AC",
  "100 \u2013 250 k\u20AC",
  "250 \u2013 500 k\u20AC",
  "500 k\u20AC \u2013 1 M\u20AC",
  "1 \u2013 3 M\u20AC",
  "3 \u2013 5 M\u20AC",
  "5 \u2013 10 M\u20AC",
  "> 10 M\u20AC"
];
var AMOUNT_RANGE_OPTIONS = AMOUNT_RANGES.map((v) => ({ value: v, label: v }));

// src/lib/rangeBounds.ts
var K = 1e3;
var M = 1e6;
var BOUNDS = {
  "< 100 k\u20AC": { min: 0, max: 100 * K },
  "100 \u2013 250 k\u20AC": { min: 100 * K, max: 250 * K },
  "250 \u2013 500 k\u20AC": { min: 250 * K, max: 500 * K },
  "500 k\u20AC \u2013 1 M\u20AC": { min: 500 * K, max: 1 * M },
  "1 \u2013 3 M\u20AC": { min: 1 * M, max: 3 * M },
  "3 \u2013 5 M\u20AC": { min: 3 * M, max: 5 * M },
  "5 \u2013 10 M\u20AC": { min: 5 * M, max: 10 * M },
  "> 10 M\u20AC": { min: 10 * M, max: null }
};
var normalize2 = (v) => v.replace(/[\u2012\u2013\u2014\u2212-]/g, "-").replace(/[\s\u00a0\u202f]+/g, "").toLowerCase();
var BY_NORMALIZED = new Map(
  AMOUNT_RANGES.map((label) => [normalize2(label), BOUNDS[label]])
);
function rangeBounds(value) {
  if (!value) return null;
  const found = BY_NORMALIZED.get(normalize2(value));
  return found ? { ...found } : null;
}

// src/lib/buyerProject.ts
var BUYER_TYPES = ["individuel", "entreprise", "investisseur"];
var EXPERIENCE_LEVELS = ["debutant", "experimente", "dirigeant", "serial"];
var TIMELINES = ["lt6", "6-12", "12-24", "gt24", "open"];
var TEAM_SIZES = ["solo", "1-5", "6-20", "21-50", "50+"];
var TEAM_SIZE_BOUNDS = {
  solo: { min: 0, max: 0 },
  "1-5": { min: 1, max: 5 },
  "6-20": { min: 6, max: 20 },
  "21-50": { min: 21, max: 50 },
  "50+": { min: 51, max: null }
};
var BUYER_ROLES = ["exploitant", "dirigeant", "investisseur"];
var emptyBuyerProject = () => ({
  buyerType: "",
  sectors: [],
  excludedSectors: [],
  teamSize: "",
  role: "",
  countries: [],
  regions: [],
  departments: [],
  budget: "",
  revenue: "",
  apport: null,
  experience: "",
  timeline: "",
  ambitions: "",
  legacy: { buyerType: "", sectors: [], zones: [], budget: "", revenue: "", apport: "", experience: "" }
});
var fold = (s) => s.toLowerCase().normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[’']/g, "'").replace(/\s+/g, " ").trim();
var str = (v) => typeof v === "string" ? v.trim() : typeof v === "number" ? String(v) : "";
var splitList = (v) => str(v).split(/[,;\n]+/).map((x) => x.trim()).filter(Boolean);
var uniq = (list) => Array.from(new Set(list));
var INDUSTRY_BY_FOLD = new Map(INDUSTRIES.map((k) => [fold(k), k]));
var REGION_BY_FOLD = new Map(
  FR_REGIONS.flatMap((r2) => [[fold(r2.key), r2.key], [fold(r2.label), r2.key]])
);
var DEPARTMENT_BY_FOLD = new Map(DEPARTMENTS.map((d) => [fold(d.name), d.code]));
function toSector(raw) {
  const canonical = canonicalIndustry(raw);
  return INDUSTRY_BY_FOLD.get(fold(canonical)) ?? "";
}
function toZone(raw) {
  if (isCountryKey(raw)) return { country: raw };
  const named = raw.length > 2 ? canonicalCountry(raw) : "";
  if (isMarket(named)) return { country: named };
  if (isRegionKey(raw.toUpperCase())) return { region: regionStoreKey(raw.toUpperCase()) };
  const f = fold(raw);
  const region = REGION_BY_FOLD.get(f);
  if (region) return { region };
  const code = canonicalDepartment(raw.replace(/^d[ée]p(artement)?\.?\s*:?\s*/i, ""));
  if (code) return { department: code };
  const inText = raw.match(/\b(\d{2,3}|2[abAB])\b/);
  if (inText && canonicalDepartment(inText[1]) && DEPARTMENT_BY_FOLD.has(fold(raw.replace(inText[0], "").replace(/[()\-–]/g, " ")))) {
    return { department: canonicalDepartment(inText[1]) };
  }
  const byName = DEPARTMENT_BY_FOLD.get(f);
  if (byName) return { department: byName };
  return {};
}
function parseAmounts(text) {
  const src = str(text).toLowerCase().replace(/[  ]/g, " ");
  if (!src) return [];
  const re = /(\d[\d .,]*)\s*(millions?|mio|m€|m\b|k€|k\b|mille)?/g;
  const found = [];
  for (const m of src.matchAll(re)) {
    const unit = !m[2] ? 0 : m[2].startsWith("k") || m[2] === "mille" ? 1e3 : 1e6;
    let digits2 = m[1].trim().replace(/[.,]$/, "");
    if (unit) digits2 = digits2.replace(/\s/g, "").replace(",", ".");
    else digits2 = digits2.replace(/[ .,](?=\d{3}(\D|$))/g, "").replace(/\s/g, "").replace(",", ".");
    const value = parseFloat(digits2);
    if (Number.isFinite(value) && value > 0) found.push({ value, unit });
  }
  const lastUnit = found.length ? found[found.length - 1].unit : 0;
  return found.map((f) => Math.round(f.value * (f.unit || (f.value < 1e3 && lastUnit ? lastUnit : 1))));
}
function rangeForAmount(amount) {
  if (!Number.isFinite(amount) || amount <= 0) return "";
  for (const label of AMOUNT_RANGES) {
    const b = rangeBounds(label);
    if (b.max === null || amount <= b.max) return label;
  }
  return "";
}
function toRange(raw) {
  if (!raw) return "";
  if (rangeBounds(raw)) {
    const target = rangeBounds(raw);
    return AMOUNT_RANGES.find((l) => {
      const b = rangeBounds(l);
      return b.min === target.min && b.max === target.max;
    }) ?? "";
  }
  const amounts = parseAmounts(raw);
  return amounts.length ? rangeForAmount(Math.max(...amounts)) : "";
}
var TIMELINE_TAG = /^\s*\[delai:([a-z0-9-]+)\]\s*/i;
function parseBuyerProject(row) {
  const p2 = emptyBuyerProject();
  if (!row) return p2;
  const type = fold(str(row.buyer_type));
  if (BUYER_TYPES.includes(type)) p2.buyerType = type;
  else p2.legacy.buyerType = str(row.buyer_type);
  for (const raw of splitList(row.target_sectors)) {
    const key = toSector(raw);
    if (key) p2.sectors.push(key);
    else p2.legacy.sectors.push(raw);
  }
  p2.sectors = uniq(p2.sectors);
  p2.legacy.sectors = uniq(p2.legacy.sectors);
  p2.excludedSectors = uniq(splitList(row.target_excluded_sectors).map(toSector).filter(Boolean)).filter((k) => !p2.sectors.includes(k));
  const team = str(row.target_team_size);
  if (TEAM_SIZES.includes(team)) p2.teamSize = team;
  const role = fold(str(row.buyer_role));
  if (BUYER_ROLES.includes(role)) p2.role = role;
  for (const raw of splitList(row.target_geo)) {
    const z = toZone(raw);
    if (z.country) p2.countries.push(z.country);
    else if (z.region) p2.regions.push(z.region);
    else if (z.department) p2.departments.push(z.department);
    else p2.legacy.zones.push(raw);
  }
  p2.countries = MARKET_CODES.filter((c) => p2.countries.includes(c));
  p2.regions = uniq(p2.regions);
  p2.departments = uniq(p2.departments);
  p2.legacy.zones = uniq(p2.legacy.zones);
  const budget = str(row.target_budget);
  p2.budget = toRange(budget);
  if (budget && !rangeBounds(budget)) p2.legacy.budget = budget;
  const revenue = str(row.target_revenue);
  p2.revenue = toRange(revenue);
  if (revenue && !rangeBounds(revenue)) p2.legacy.revenue = revenue;
  const apport = str(row.apport);
  if (apport) {
    const amounts = rangeBounds(apport) ? [] : parseAmounts(apport);
    if (amounts.length === 1 && !/[<>]|moins|plus|jusqu|environ|max|min/i.test(apport)) p2.apport = amounts[0];
    else p2.legacy.apport = apport;
  }
  const exp = fold(str(row.experience));
  if (EXPERIENCE_LEVELS.includes(exp)) p2.experience = exp;
  else p2.legacy.experience = str(row.experience);
  const ambitions = typeof row.ambitions === "string" ? row.ambitions : "";
  const tag = ambitions.match(TIMELINE_TAG);
  if (tag && TIMELINES.includes(tag[1].toLowerCase())) p2.timeline = tag[1].toLowerCase();
  p2.ambitions = (tag ? ambitions.replace(TIMELINE_TAG, "") : ambitions).trim();
  return p2;
}
var departmentLabel = (code) => `${departmentName(code) || code} (${code})`;
function zoneLabels(p2, lang = "fr") {
  return [...p2.countries.map((c) => regionLabel(c, lang)), ...p2.regions.map((k) => regionLabel(k, lang)), ...p2.departments.map(departmentLabel), ...p2.legacy.zones];
}
var budgetLabel = (p2) => p2.legacy.budget || p2.budget;
var revenueLabel = (p2) => p2.legacy.revenue || p2.revenue;
var FIELD_WEIGHTS = [
  ["sectors", 20],
  ["budget", 20],
  ["zones", 15],
  ["apport", 15],
  ["timeline", 10],
  ["buyerType", 5],
  ["experience", 5],
  ["revenue", 5],
  ["ambitions", 5]
];
function isFilled(p2, f) {
  switch (f) {
    case "sectors":
      return p2.sectors.length + p2.legacy.sectors.length > 0;
    case "zones":
      return p2.countries.length + p2.regions.length + p2.departments.length + p2.legacy.zones.length > 0;
    case "budget":
      return !!(p2.budget || p2.legacy.budget);
    case "apport":
      return p2.apport !== null || !!p2.legacy.apport;
    case "timeline":
      return !!p2.timeline;
    case "buyerType":
      return !!(p2.buyerType || p2.legacy.buyerType);
    case "experience":
      return !!(p2.experience || p2.legacy.experience);
    case "revenue":
      return !!(p2.revenue || p2.legacy.revenue);
    case "ambitions":
      return !!p2.ambitions.trim();
  }
}
function projectCompleteness(p2) {
  let score = 0;
  const missing = [];
  for (const [field, weight2] of FIELD_WEIGHTS) {
    if (isFilled(p2, field)) score += weight2;
    else missing.push(field);
  }
  const imprecise = [];
  if (p2.legacy.sectors.length) imprecise.push("sectors");
  if (p2.legacy.zones.length) imprecise.push("zones");
  if (p2.legacy.budget) imprecise.push("budget");
  if (p2.legacy.apport) imprecise.push("apport");
  if (p2.legacy.buyerType) imprecise.push("buyerType");
  if (p2.legacy.experience) imprecise.push("experience");
  if (p2.legacy.revenue) imprecise.push("revenue");
  return { score, missing, imprecise };
}
function regionOfDepartment(code) {
  const c = code.toLowerCase();
  return FR_REGIONS.find((r2) => r2.keywords.includes(c))?.key ?? "";
}
function toBuyerCriteria(p2) {
  const regions = uniq([...p2.regions, ...p2.departments.map(regionOfDepartment).filter(Boolean)]).filter(isRegionKey);
  const budget = rangeBounds(p2.budget);
  const revenue = rangeBounds(p2.revenue);
  const team = p2.teamSize ? TEAM_SIZE_BOUNDS[p2.teamSize] : null;
  return {
    industries: [...p2.sectors],
    excludedIndustries: [...p2.excludedSectors],
    countries: [...p2.countries],
    regions,
    budgetMin: budget?.min ?? 0,
    budgetMax: budget?.max ?? 0,
    apport: p2.apport,
    revenueMin: revenue?.min ?? null,
    revenueMax: revenue?.max ?? null,
    teamMin: team ? team.min : null,
    teamMax: team ? team.max : null,
    role: p2.role || null
  };
}

// src/components/assistant/engine/knowledge.ts
var p = (...blocks) => blocks.join("\n\n");
var ul = (...items) => items.map((item) => `- ${item}`).join("\n");
var KNOWLEDGE = [
  // ───────────────────────── Rassurer / général ─────────────────────────
  {
    id: "par-ou-commencer",
    step: 0,
    question: { fr: "Par o\xF9 commencer ?", en: "Where do I start?" },
    answer: {
      fr: p(
        "C'est normal de ne pas savoir : on ne vend pas son affaire tous les jours. Bonne nouvelle, cela se fait pas \xE0 pas, et vous n'avez rien \xE0 d\xE9cider aujourd'hui.",
        "Le chemin tient en sept \xE9tapes : faire le point, comprendre vos chiffres, estimer un prix, cr\xE9er l'annonce, pr\xE9parer les documents, r\xE9pondre aux repreneurs, puis n\xE9gocier et signer.",
        "La toute premi\xE8re \xE9tape ne demande aucun papier : dire ce que vous vendez, pourquoi, et pour quand. Je vous pose les questions une par une, si vous voulez."
      ),
      en: p(
        "It's normal not to know: nobody sells their business every day. The good news is that it happens one step at a time, and you don't have to decide anything today.",
        "The path has seven steps: take stock, understand your figures, estimate a price, create your listing, prepare your documents, answer buyers, then negotiate and sign.",
        "The very first step needs no paperwork: say what you are selling, why, and by when. I can ask you the questions one at a time if you like."
      )
    },
    keywords: {
      fr: [
        "par ou commencer",
        "je ne sais pas par ou commencer",
        "je sais pas par ou commencer",
        "comment faire pour vendre",
        "comment vendre mon commerce",
        "je veux vendre",
        "vendre mon affaire",
        "ceder mon entreprise",
        "je suis perdu",
        "je suis perdue",
        "aide moi",
        "les etapes",
        "premiere fois",
        "commencer",
        "debuter",
        "demarrer",
        "vendre"
      ],
      en: [
        "where do i start",
        "where to start",
        "how do i sell my business",
        "how to sell my shop",
        "i want to sell",
        "sell my business",
        "i am lost",
        "no idea where to begin",
        "help me",
        "the steps",
        "first time",
        "get started",
        "begin",
        "start",
        "sell"
      ]
    },
    related: ["etape-1", "quand-commencer", "peur-de-mal-vendre"],
    suggestFlow: "start"
  },
  {
    id: "peur-de-mal-vendre",
    step: 0,
    question: { fr: "J'ai peur de mal vendre", en: "I'm afraid of getting it wrong" },
    answer: {
      fr: p(
        "Cette crainte est saine : elle montre que vous tenez \xE0 ce que vous avez construit. Et on s'en prot\xE8ge avec quelques habitudes simples.",
        ul(
          "**Conna\xEEtre son prix** avant de recevoir la premi\xE8re offre, pour ne pas le d\xE9couvrir dans la bouche du repreneur.",
          "**Ne rien signer seul** : faites relire tout document par votre expert-comptable, un avocat ou un notaire.",
          "**Ne montrer vos documents sensibles** qu'apr\xE8s un engagement de confidentialit\xE9.",
          "**Prendre votre temps** : un repreneur s\xE9rieux accepte que vous r\xE9fl\xE9chissiez."
        ),
        "Voulez-vous commencer par une fourchette de prix ? C'est ce qui rassure le plus."
      ),
      en: p(
        "That worry is healthy: it shows you care about what you have built. A few simple habits protect you.",
        ul(
          "**Know your price** before the first offer arrives, so you don't hear it first from the buyer.",
          "**Never sign alone**: have every document read by your accountant, a lawyer or a notaire (French notary).",
          "**Only show sensitive documents** after a confidentiality agreement.",
          "**Take your time**: a serious buyer accepts that you need to think."
        ),
        "Shall we start with a price range? That is usually the most reassuring step."
      )
    },
    keywords: {
      fr: [
        "peur de mal vendre",
        "peur de me faire avoir",
        "me faire avoir",
        "me faire arnaquer",
        "arnaque",
        "arnaquer",
        "j ai peur",
        "jai peur",
        "me faire rouler",
        "brader",
        "vendre trop bas",
        "pas confiance",
        "mefiance",
        "inquiet",
        "inquiete",
        "angoisse",
        "stress"
      ],
      en: [
        "afraid of selling badly",
        "afraid of being ripped off",
        "ripped off",
        "scam",
        "scammed",
        "i am scared",
        "i am afraid",
        "being cheated",
        "sell too cheap",
        "undersell",
        "do not trust",
        "worried",
        "anxious",
        "nervous"
      ]
    },
    related: ["estimer-prix", "repreneur-serieux", "besoin-intermediaire"]
  },
  {
    id: "besoin-intermediaire",
    step: 0,
    question: { fr: "Ai-je besoin d'un interm\xE9diaire ou d'un expert-comptable ?", en: "Do I need a broker or an accountant?" },
    answer: {
      fr: p(
        "Vous pouvez trouver votre repreneur vous-m\xEAme : c'est \xE0 cela que sert votre annonce sur Globly. Un interm\xE9diaire (agent ou cabinet sp\xE9cialis\xE9) cherche des repreneurs \xE0 votre place, contre une commission ; ce n'est pas obligatoire.",
        "En revanche, ne vous passez pas de professionnels pour trois choses :",
        ul(
          "le **prix** et la **fiscalit\xE9** de la vente : votre expert-comptable ;",
          "les **actes** (lettre d'intention, compromis, acte de vente) : un avocat ou un notaire ;",
          "le **bail** et les **salari\xE9s** : l'un ou l'autre selon votre situation."
        ),
        "Le plus simple : pr\xE9venez d\xE8s maintenant votre expert-comptable que vous pensez \xE0 vendre."
      ),
      en: p(
        "You can find your buyer yourself: that is what your Globly listing is for. A broker looks for buyers on your behalf in exchange for a commission; it is not compulsory.",
        "But do not go without professionals for three things:",
        ul(
          "the **price** and the **tax** on the sale: your chartered accountant (expert-comptable);",
          "the **legal documents** (letter of intent, preliminary agreement, deed of sale): a lawyer or a notaire (French notary);",
          "the **lease** and your **employees**: one or the other, depending on your situation."
        ),
        "The simplest move: tell your accountant now that you are thinking of selling."
      )
    },
    keywords: {
      fr: [
        "intermediaire",
        "besoin d un intermediaire",
        "agent immobilier",
        "agence",
        "cabinet de cession",
        "courtier",
        "commission",
        "besoin d un expert comptable",
        "besoin d un avocat",
        "vendre seul",
        "vendre tout seul",
        "me faire accompagner",
        "qui peut m aider",
        "conseiller",
        "professionnel"
      ],
      en: [
        "broker",
        "do i need a broker",
        "business broker",
        "agent",
        "agency",
        "commission",
        "do i need an accountant",
        "do i need a lawyer",
        "sell on my own",
        "sell by myself",
        "who can help me",
        "adviser",
        "advisor",
        "professional help"
      ]
    },
    related: ["redaction-actes-cout", "estimer-prix", "peur-de-mal-vendre"]
  },
  // ───────────────────────── Étape 1 — Faire le point ─────────────────────────
  {
    id: "etape-1",
    step: 1,
    question: { fr: "\xC9tape 1 : faire le point sur mon activit\xE9", en: "Step 1: take stock of my business" },
    answer: {
      fr: p(
        "Avant de parler de prix, on pose les bases : ce que vous vendez, pourquoi, et pour quand. Un repreneur vous posera ces trois questions d\xE8s le premier \xE9change ; y avoir r\xE9fl\xE9chi vous rend tout de suite plus cr\xE9dible.",
        ul(
          "**Ce que vous vendez** : l'activit\xE9 seule, ou aussi les murs ? Avec le stock, le mat\xE9riel, l'\xE9quipe ?",
          "**Pourquoi** : retraite, autre projet, fatigue, d\xE9m\xE9nagement. Une raison claire rassure.",
          "**Pour quand** : une date souhait\xE9e, m\xEAme approximative.",
          "**Ce qui fait votre force** : l'emplacement, les habitu\xE9s, un savoir-faire, une \xE9quipe fid\xE8le."
        ),
        "Notez ces quatre r\xE9ponses en quelques lignes : elles serviront de base \xE0 votre annonce."
      ),
      en: p(
        "Before talking about price, we lay the foundations: what you are selling, why, and by when. A buyer will ask these three questions in the first conversation; having thought about them makes you credible straight away.",
        ul(
          "**What you are selling**: the business only, or the premises too? With stock, equipment, staff?",
          "**Why**: retirement, another project, tiredness, moving away. A clear reason is reassuring.",
          "**By when**: a target date, even a rough one.",
          "**Your strengths**: location, regular customers, know-how, a loyal team."
        ),
        "Write down these four answers in a few lines: they will be the basis of your listing."
      )
    },
    keywords: {
      fr: [
        "faire le point",
        "faire le point sur mon activite",
        "etape 1",
        "etape une",
        "premiere etape",
        "quelles questions me poser",
        "pourquoi je vends",
        "raison de la vente",
        "ce que je vends",
        "mes atouts",
        "points forts",
        "bilan de mon activite",
        "poser les bases"
      ],
      en: [
        "take stock",
        "take stock of my business",
        "step 1",
        "step one",
        "first step",
        "what questions should i ask myself",
        "why am i selling",
        "reason for selling",
        "what am i selling",
        "my strengths",
        "strong points",
        "lay the foundations"
      ]
    },
    related: ["quand-commencer", "rendre-attirante", "dependance-dirigeant"]
  },
  {
    id: "quand-commencer",
    step: 1,
    question: { fr: "Quand commencer \xE0 pr\xE9parer la vente ?", en: "When should I start preparing the sale?" },
    answer: {
      fr: p(
        "Le plus t\xF4t possible, bien avant de publier une annonce. Une vente pr\xE9par\xE9e se passe mieux et se n\xE9gocie mieux qu'une vente d\xE9cid\xE9e dans l'urgence.",
        "S'y prendre t\xF4t vous laisse le temps de :",
        ul(
          "mettre vos comptes au propre et pr\xE9senter de belles ann\xE9es ;",
          "regarder votre bail (sa date de fin, ses clauses) ;",
          "r\xE9gler les petits points qui f\xE2chent : mat\xE9riel en panne, contrat flou, litige en cours ;",
          "v\xE9rifier avec votre expert-comptable ce que la vente vous laissera r\xE9ellement."
        ),
        "Si vous visez la retraite, parlez-en \xE0 votre expert-comptable d\xE8s maintenant : la date de la vente peut compter."
      ),
      en: p(
        "As early as you can, well before you publish a listing. A prepared sale goes more smoothly and negotiates better than one decided in a hurry.",
        "Starting early gives you time to:",
        ul(
          "tidy up your accounts and show good years;",
          "look at your lease (its end date, its clauses);",
          "fix the small things that put buyers off: broken equipment, a vague contract, an ongoing dispute;",
          "check with your accountant what the sale will really leave you."
        ),
        "If you are aiming for retirement, talk to your accountant now: the date of the sale can matter."
      )
    },
    keywords: {
      fr: [
        "quand commencer",
        "quand m y prendre",
        "combien de temps avant",
        "a l avance",
        "anticiper",
        "trop tot",
        "trop tard",
        "quand vendre",
        "bon moment pour vendre",
        "meilleur moment",
        "preparer la vente",
        "dans deux ans",
        "dans un an"
      ],
      en: [
        "when to start",
        "when should i start",
        "how far ahead",
        "in advance",
        "plan ahead",
        "too early",
        "too late",
        "when to sell",
        "right time to sell",
        "best time to sell",
        "prepare the sale",
        "in two years",
        "next year"
      ]
    },
    related: ["duree-cession", "rendre-attirante", "depart-retraite"]
  },
  {
    id: "duree-cession",
    step: 1,
    question: { fr: "Combien de temps dure une vente ?", en: "How long does a sale take?" },
    answer: {
      fr: p(
        "Personne ne peut vous donner une dur\xE9e s\xFBre. Une cession se compte en **mois**, pas en semaines, et parfois davantage.",
        "Cela d\xE9pend surtout :",
        ul(
          "du **prix** demand\xE9 : un prix coh\xE9rent attire plus vite ;",
          "de votre **m\xE9tier** et de votre **emplacement** ;",
          "de votre **dossier** : des documents pr\xEAts \xE9vitent des allers-retours ;",
          "du **financement** du repreneur : la r\xE9ponse de sa banque prend du temps ;",
          "des **formalit\xE9s** entre l'accord et la signature finale."
        ),
        "Ce qui est entre vos mains : un prix r\xE9aliste et un dossier pr\xEAt avant la premi\xE8re visite."
      ),
      en: p(
        "Nobody can give you a guaranteed timeline. A sale is counted in **months**, not weeks, and sometimes longer.",
        "It mostly depends on:",
        ul(
          "the asking **price**: a consistent price attracts buyers faster;",
          "your **trade** and your **location**;",
          "your **file**: ready documents avoid back-and-forth;",
          "the buyer's **financing**: their bank's answer takes time;",
          "the **formalities** between the agreement and the final signature."
        ),
        "What is in your hands: a realistic price and a file that is ready before the first visit."
      )
    },
    keywords: {
      fr: [
        "combien de temps",
        "combien de temps pour vendre",
        "duree de la vente",
        "duree d une cession",
        "ca prend combien de temps",
        "c est long",
        "delai de vente",
        "vendre vite",
        "vendre rapidement",
        "en combien de mois",
        "ca dure combien",
        "urgent",
        "presse"
      ],
      en: [
        "how long",
        "how long does it take",
        "how long to sell",
        "length of the sale",
        "timeline",
        "time frame",
        "sell fast",
        "sell quickly",
        "how many months",
        "is it long",
        "urgent",
        "in a hurry"
      ]
    },
    related: ["quand-commencer", "prix-trop-haut", "liste-documents"]
  },
  {
    id: "discretion",
    step: 1,
    question: { fr: "Comment rester discret ?", en: "How do I keep it quiet?" },
    answer: {
      fr: p(
        "Vous avez raison d'y penser : une rumeur de vente peut inqui\xE9ter vos salari\xE9s, vos clients et vos fournisseurs avant m\xEAme qu'un repreneur existe.",
        ul(
          "R\xE9digez une annonce qui d\xE9crit l'affaire **sans la nommer** : le m\xE9tier, la ville ou le quartier, pas l'enseigne.",
          "Sur Globly, vous pouvez **masquer votre num\xE9ro SIRET** et choisir de ne pas partager vos chiffres d\xE9taill\xE9s.",
          "Gardez les documents sensibles dans la **data room** : seuls les repreneurs ayant sign\xE9 un engagement de confidentialit\xE9 peuvent l'ouvrir.",
          "Organisez les **visites en dehors des heures d'ouverture**."
        ),
        "Pour vos salari\xE9s, la discr\xE9tion a une limite : la loi encadre leur information. Voyez la fiche \xE0 ce sujet."
      ),
      en: p(
        "You are right to think about it: a rumour of a sale can worry your staff, customers and suppliers before a buyer even exists.",
        ul(
          "Write a listing that describes the business **without naming it**: the trade, the town or district, not the shop name.",
          "On Globly you can **hide your SIRET number** (your French business ID) and choose not to share your detailed figures.",
          "Keep sensitive documents in the **data room**: only buyers who have signed a confidentiality agreement can open it.",
          "Hold **visits outside opening hours**."
        ),
        "With your employees, discretion has a limit: the law frames how they are informed. See the card on that subject."
      )
    },
    keywords: {
      fr: [
        "rester discret",
        "discretion",
        "discret",
        "confidentiel",
        "sans que ca se sache",
        "que personne ne sache",
        "mes clients vont savoir",
        "mes fournisseurs",
        "rumeur",
        "en secret",
        "secret",
        "cacher la vente",
        "concurrents",
        "bouche a oreille"
      ],
      en: [
        "keep it quiet",
        "discretion",
        "discreet",
        "confidential sale",
        "without anyone knowing",
        "nobody should know",
        "my customers will find out",
        "my suppliers",
        "rumour",
        "rumor",
        "in secret",
        "secret",
        "hide the sale",
        "competitors"
      ]
    },
    related: ["anonymat-siret", "prevenir-salaries", "nda"]
  },
  {
    id: "prevenir-salaries",
    step: 1,
    question: { fr: "Dois-je pr\xE9venir mes salari\xE9s ?", en: "Do I have to tell my employees?" },
    answer: {
      fr: p(
        "Oui, \xE0 un moment donn\xE9, et ce n'est pas seulement une question de d\xE9licatesse. Dans beaucoup de petites entreprises, la loi pr\xE9voit que les salari\xE9s soient **inform\xE9s du projet de vente avant qu'elle ne se fasse**, notamment pour leur permettre de proposer eux-m\xEAmes de reprendre.",
        "Le moment, la fa\xE7on de le faire et les cas o\xF9 cela s'applique d\xE9pendent de votre situation. Une erreur peut co\xFBter cher : faites-vous pr\xE9ciser la r\xE8gle par votre expert-comptable ou un avocat **avant** de signer quoi que ce soit.",
        "Autre principe \xE0 conna\xEEtre : en r\xE8gle g\xE9n\xE9rale, les contrats de travail se poursuivent avec le repreneur. Votre \xE9quipe n'est pas \xAB vendue \xBB, elle continue.",
        "C\xF4t\xE9 humain : mieux vaut qu'ils l'apprennent de vous que par un bruit de couloir."
      ),
      en: p(
        "Yes, at some point, and not only out of courtesy. In many small French businesses, the law requires that employees be **informed of the planned sale before it happens**, in particular so they can offer to take over themselves.",
        "When, how, and whether it applies depends on your situation. A mistake can be costly: have your accountant or a lawyer spell out the rule **before** you sign anything.",
        'Another principle worth knowing: as a general rule, employment contracts carry on with the buyer. Your team is not being "sold"; it continues.',
        "On the human side: better they hear it from you than through gossip."
      )
    },
    keywords: {
      fr: [
        "prevenir mes salaries",
        "informer les salaries",
        "dire a mes salaries",
        "dire a mes employes",
        "mes salaries",
        "mes employes",
        "salaries",
        "employes",
        "mon equipe",
        "personnel",
        "contrats de travail",
        "que deviennent mes salaries",
        "licencier",
        "mon apprenti",
        "ma vendeuse"
      ],
      en: [
        "tell my employees",
        "inform employees",
        "tell my staff",
        "my employees",
        "my staff",
        "employees",
        "staff",
        "my team",
        "workers",
        "employment contracts",
        "what happens to my employees",
        "lay off",
        "my apprentice"
      ]
    },
    related: ["discretion", "besoin-intermediaire", "accompagnement-repreneur"]
  },
  {
    id: "rendre-attirante",
    step: 1,
    question: { fr: "Comment rendre mon affaire plus attirante ?", en: "How do I make my business more attractive?" },
    answer: {
      fr: p(
        "Un repreneur ach\xE8te ce qu'il voit et ce qu'il comprend. Quelques gestes simples, faits quelques mois avant, changent son regard :",
        ul(
          "**Un lieu soign\xE9** : un coup de peinture, une vitrine nette, du mat\xE9riel entretenu et en \xE9tat de marche.",
          "**Des comptes lisibles** : s\xE9parez bien vos d\xE9penses personnelles de celles de l'affaire.",
          "**Des habitudes \xE9crites** : vos fournisseurs, vos recettes, vos horaires, vos tarifs, noir sur blanc.",
          "**Des papiers en ordre** : bail, contrats, contr\xF4les et autorisations \xE0 jour."
        ),
        "N'engagez pas de gros travaux juste pour vendre sans en parler \xE0 votre expert-comptable : ils ne se retrouvent pas toujours dans le prix."
      ),
      en: p(
        "A buyer buys what they can see and understand. A few simple things, done some months ahead, change how they look at you:",
        ul(
          "**A well-kept place**: fresh paint, a clean shop window, maintained equipment in working order.",
          "**Readable accounts**: keep your personal spending clearly apart from the business's.",
          "**Written habits**: your suppliers, recipes, opening hours and prices, in black and white.",
          "**Paperwork in order**: lease, contracts, inspections and permits up to date."
        ),
        "Don't start major works just to sell without asking your accountant: they don't always come back in the price."
      )
    },
    keywords: {
      fr: [
        "rendre mon affaire plus attirante",
        "plus attirante",
        "attractive",
        "valoriser mon commerce",
        "ameliorer avant de vendre",
        "faire des travaux",
        "travaux avant de vendre",
        "refaire la vitrine",
        "donner envie",
        "mettre en valeur",
        "embellir",
        "renover",
        "coup de peinture"
      ],
      en: [
        "make my business more attractive",
        "more attractive",
        "more appealing",
        "improve before selling",
        "renovate before selling",
        "should i do works",
        "refurbish",
        "spruce up",
        "increase the value",
        "add value",
        "fresh paint",
        "tidy up"
      ]
    },
    related: ["facteurs-prix", "dependance-dirigeant", "photos-annonce"]
  },
  {
    id: "dependance-dirigeant",
    step: 1,
    question: { fr: "Et si tout repose sur moi ?", en: "What if everything depends on me?" },
    answer: {
      fr: p(
        "C'est tr\xE8s fr\xE9quent dans un petit commerce : les clients viennent pour vous, vous seul connaissez les recettes, les fournisseurs, les codes. Le repreneur se demande alors : \xAB que reste-t-il quand il sera parti ? \xBB Plus la r\xE9ponse est floue, plus il baisse son prix.",
        "Vous pouvez r\xE9duire cette d\xE9pendance :",
        ul(
          "**\xE9crire** ce que vous faites de t\xEAte (recettes, tarifs, contacts, r\xE9glages) ;",
          "**confier** peu \xE0 peu des t\xE2ches \xE0 un salari\xE9 ;",
          "**pr\xE9senter** vous-m\xEAme le repreneur \xE0 vos clients et fournisseurs ;",
          "**proposer** de rester quelque temps apr\xE8s la vente pour passer le relais."
        ),
        "Commencez par une liste : \xAB ce que je suis seul \xE0 savoir faire \xBB."
      ),
      en: p(
        'This is very common in a small business: customers come for you, and only you know the recipes, the suppliers, the codes. The buyer then wonders: "what is left once the owner has gone?" The vaguer the answer, the lower their price.',
        "You can reduce that dependence:",
        ul(
          "**write down** what you do from memory (recipes, prices, contacts, settings);",
          "**hand over** tasks to an employee little by little;",
          "**introduce** the buyer to your customers and suppliers yourself;",
          "**offer** to stay on for a while after the sale to hand over."
        ),
        'Start with a list: "things only I know how to do".'
      )
    },
    keywords: {
      fr: [
        "tout repose sur moi",
        "depend de moi",
        "dependance au dirigeant",
        "les clients viennent pour moi",
        "sans moi ca ne marche pas",
        "je fais tout",
        "je suis seul",
        "je travaille seul",
        "homme cle",
        "personne cle",
        "mon savoir faire",
        "mes recettes",
        "clientele attachee"
      ],
      en: [
        "everything depends on me",
        "depends on me",
        "owner dependence",
        "customers come for me",
        "it does not run without me",
        "i do everything",
        "i work alone",
        "key person",
        "key man",
        "my know how",
        "my recipes",
        "one man business"
      ]
    },
    related: ["accompagnement-repreneur", "rendre-attirante", "facteurs-prix"]
  },
  // ───────────────────────── Étape 2 — Comprendre mes chiffres ─────────────────────────
  {
    id: "etape-2",
    step: 2,
    question: { fr: "\xC9tape 2 : comprendre mes chiffres", en: "Step 2: understand my figures" },
    answer: {
      fr: p(
        "Deux chiffres suffisent pour parler avec un repreneur : le **chiffre d'affaires** (tout ce qui rentre dans l'ann\xE9e) et l'**EBE** (ce qu'il vous reste une fois les charges courantes pay\xE9es). C'est sur eux que repose le prix.",
        ul(
          "Sortez vos **trois derniers bilans**, ou demandez-les \xE0 votre expert-comptable.",
          "Rep\xE9rez votre chiffre d'affaires de chaque ann\xE9e.",
          "Demandez votre EBE \xE0 votre expert-comptable s'il n'appara\xEEt pas clairement.",
          "Notez ce qui explique une bonne ou une mauvaise ann\xE9e : travaux dans la rue, arr\xEAt maladie, nouveau concurrent."
        ),
        "Vous n'avez pas besoin de devenir comptable : il faut seulement pouvoir expliquer ces deux chiffres avec vos mots."
      ),
      en: p(
        "Two figures are enough to talk to a buyer: your **revenue** (everything that comes in over the year) and your **EBITDA**, called EBE in France (what is left once day-to-day costs are paid). The price rests on them.",
        ul(
          "Get out your **last three sets of annual accounts**, or ask your accountant for them.",
          "Find your revenue for each year.",
          "Ask your accountant for your EBITDA if it is not clearly shown.",
          "Note what explains a good or a bad year: roadworks, sick leave, a new competitor."
        ),
        "You don't need to become an accountant: you only need to explain these two figures in your own words."
      )
    },
    keywords: {
      fr: [
        "comprendre mes chiffres",
        "etape 2",
        "etape deux",
        "mes chiffres",
        "explique moi mes chiffres",
        "je ne comprends pas mes chiffres",
        "je comprends rien aux chiffres",
        "la compta",
        "comptabilite",
        "je ne suis pas comptable",
        "quels chiffres regarder",
        "chiffres importants",
        "chiffres cles"
      ],
      en: [
        "understand my figures",
        "understand my numbers",
        "step 2",
        "step two",
        "my figures",
        "my numbers",
        "explain my figures",
        "i do not understand the numbers",
        "accounting",
        "bookkeeping",
        "i am not an accountant",
        "which figures matter",
        "key figures"
      ]
    },
    related: ["chiffre-affaires", "ebe", "trois-annees"]
  },
  {
    id: "chiffre-affaires",
    step: 2,
    question: { fr: "C'est quoi le chiffre d'affaires ?", en: "What is revenue?" },
    answer: {
      fr: p(
        "Le **chiffre d'affaires** (souvent abr\xE9g\xE9 \xAB CA \xBB), c'est le total de ce que vous avez vendu dans l'ann\xE9e, avant de payer quoi que ce soit. On le donne hors taxes, c'est-\xE0-dire sans la TVA.",
        "Exemple : votre salon de coiffure encaisse en moyenne 10 000 \u20AC hors taxes par mois. Votre chiffre d'affaires annuel est de 120 000 \u20AC.",
        "Attention : ce n'est pas ce que vous gagnez. Deux commerces au m\xEAme chiffre d'affaires peuvent laisser des sommes tr\xE8s diff\xE9rentes \xE0 leur patron ; c'est l'EBE qui le montre.",
        "Vous le trouverez en haut de votre compte de r\xE9sultat, \xE0 la ligne \xAB chiffre d'affaires net \xBB."
      ),
      en: p(
        `**Revenue** (chiffre d'affaires, often shortened to "CA" in France) is the total of what you sold over the year, before paying anything. It is given excluding VAT.`,
        "Example: your hair salon takes in an average of \u20AC10,000 a month excluding VAT. Your annual revenue is \u20AC120,000.",
        "Careful: this is not what you earn. Two shops with the same revenue can leave their owners very different amounts; EBITDA is what shows that.",
        `You will find it at the top of your income statement, on the line "chiffre d'affaires net".`
      )
    },
    keywords: {
      fr: [
        "chiffre d affaires",
        "chiffre d affaire",
        "chiffre daffaires",
        "c est quoi le ca",
        "mon ca",
        "ca annuel",
        "ce qui rentre",
        "recettes",
        "ventes de l annee",
        "total des ventes",
        "hors taxes",
        "ht ou ttc",
        "encaissements",
        "la caisse"
      ],
      en: [
        "revenue",
        "what is revenue",
        "turnover",
        "annual turnover",
        "annual revenue",
        "sales figure",
        "total sales",
        "what comes in",
        "takings",
        "excluding vat",
        "top line",
        "gross sales"
      ]
    },
    related: ["ebe", "marge", "bilan-compte-resultat"]
  },
  {
    id: "ebe",
    step: 2,
    question: { fr: "C'est quoi l'EBE ?", en: "What is EBITDA?" },
    answer: {
      fr: p(
        "L'**EBE** (exc\xE9dent brut d'exploitation, que les anglophones appellent EBITDA), c'est ce qu'il vous reste dans l'ann\xE9e une fois pay\xE9s les marchandises, le loyer, les salaires et les charges, avant vos remboursements d'emprunt et vos imp\xF4ts.",
        "Exemple : votre boulangerie encaisse 300 000 \u20AC et tout cela vous co\xFBte 240 000 \u20AC. Votre EBE est de 60 000 \u20AC.",
        "C'est le chiffre que le repreneur et sa banque regardent en premier : il montre ce que l'affaire rapporte vraiment, et donc ce qu'elle permet de rembourser.",
        "Un point d'attention : si vous ne vous versez pas de salaire, le repreneur en d\xE9duira un de votre EBE. Demandez le chiffre exact \xE0 votre expert-comptable."
      ),
      en: p(
        "**EBITDA** (called EBE, exc\xE9dent brut d'exploitation, in France) is what is left over the year once you have paid for goods, rent, wages and running costs, before your loan repayments and your taxes.",
        "Example: your bakery takes in \u20AC300,000 and all of that costs you \u20AC240,000. Your EBITDA is \u20AC60,000.",
        "It is the figure the buyer and their bank look at first: it shows what the business really earns, and so what it can repay.",
        "One thing to watch: if you don't pay yourself a salary, the buyer will deduct one from your EBITDA. Ask your accountant for the exact figure."
      )
    },
    keywords: {
      fr: [
        "ebe",
        "ebitda",
        "ebidta",
        "ebita",
        "c est quoi l ebe",
        "cest quoi lebe",
        "excedent brut d exploitation",
        "excedent brut",
        "ce qu il me reste",
        "ce qui reste",
        "rentabilite",
        "ce que rapporte mon affaire",
        "combien je gagne vraiment",
        "definition ebe"
      ],
      en: [
        "ebitda",
        "ebidta",
        "ebita",
        "ebe",
        "what is ebitda",
        "what is ebe",
        "operating profit",
        "what is left over",
        "what the business earns",
        "profitability",
        "cash profit",
        "earnings before interest",
        "ebitda meaning"
      ]
    },
    related: ["trouver-ebe", "resultat-net", "estimer-prix"]
  },
  {
    id: "trouver-ebe",
    step: 2,
    question: { fr: "Je ne connais pas mon EBE", en: "I don't know my EBITDA" },
    answer: {
      fr: p(
        "Pas d'inqui\xE9tude, peu de commer\xE7ants le connaissent par c\u0153ur. Trois fa\xE7ons de l'obtenir, de la plus s\xFBre \xE0 la plus rapide :",
        ul(
          "**Le demander \xE0 votre expert-comptable** : il l'a d\xE9j\xE0 calcul\xE9, il figure dans les tableaux qu'il vous remet chaque ann\xE9e (les \xAB soldes interm\xE9diaires de gestion \xBB).",
          "**L'approcher avec votre compte de r\xE9sultat** : prenez le \xAB r\xE9sultat d'exploitation \xBB et ajoutez-y les \xAB dotations aux amortissements \xBB. Le total donne un ordre de grandeur.",
          "**Le calculer \xE0 la main** : chiffre d'affaires, moins les achats, le loyer, les salaires avec leurs charges, et les autres frais courants."
        ),
        "Pour une premi\xE8re estimation, un ordre de grandeur suffit. Avant de fixer votre prix, faites confirmer le chiffre."
      ),
      en: p(
        "Don't worry, few shopkeepers know it by heart. Three ways to get it, from the safest to the quickest:",
        ul(
          '**Ask your accountant**: they have already worked it out; it appears in the tables they give you each year (the "soldes interm\xE9diaires de gestion").',
          `**Approximate it from your income statement**: take the operating result ("r\xE9sultat d'exploitation") and add back depreciation ("dotations aux amortissements"). The total gives a rough figure.`,
          "**Work it out by hand**: revenue, minus purchases, rent, wages with their social charges, and other running costs."
        ),
        "For a first estimate, a rough figure is enough. Before setting your price, have it confirmed."
      )
    },
    keywords: {
      fr: [
        "je ne connais pas mon ebe",
        "je connais pas mon ebe",
        "trouver mon ebe",
        "calculer mon ebe",
        "comment calculer l ebe",
        "ou trouver l ebe",
        "jai pas mes chiffres",
        "j ai pas mes chiffres",
        "je n ai pas mes chiffres",
        "soldes intermediaires de gestion",
        "resultat d exploitation",
        "dotations aux amortissements",
        "calcul ebe"
      ],
      en: [
        "i do not know my ebitda",
        "find my ebitda",
        "calculate my ebitda",
        "how to calculate ebitda",
        "where to find ebitda",
        "i do not have my figures",
        "i do not have my numbers",
        "operating result",
        "add back depreciation",
        "work out ebitda",
        "ebitda calculation",
        "estimate my ebitda"
      ]
    },
    related: ["ebe", "bilan-compte-resultat", "resultat-net"]
  },
  {
    id: "resultat-net",
    step: 2,
    question: { fr: "R\xE9sultat net ou EBE : quelle diff\xE9rence ?", en: "Net profit or EBITDA: what is the difference?" },
    answer: {
      fr: p(
        "Les deux disent ce que l'affaire rapporte, mais ils ne s'arr\xEAtent pas au m\xEAme endroit.",
        ul(
          "L'**EBE** s'arr\xEAte apr\xE8s les charges de tous les jours : marchandises, loyer, salaires, frais.",
          "Le **r\xE9sultat net** va jusqu'au bout : il retire en plus l'usure comptable du mat\xE9riel (les \xAB amortissements \xBB), les int\xE9r\xEAts de vos emprunts et l'imp\xF4t de l'entreprise. C'est le b\xE9n\xE9fice, ou la perte, de la derni\xE8re ligne."
        ),
        "Pourquoi le repreneur pr\xE9f\xE8re l'EBE : vos emprunts et votre mat\xE9riel sont les v\xF4tres, pas les siens. Lui aura son propre emprunt. L'EBE lui montre ce que l'activit\xE9 d\xE9gage, quelle que soit la fa\xE7on dont elle est financ\xE9e.",
        "Un r\xE9sultat net faible n'emp\xEAche donc pas un bon EBE."
      ),
      en: p(
        "Both tell you what the business earns, but they stop at different points.",
        ul(
          "**EBITDA** stops after everyday costs: goods, rent, wages, overheads.",
          "**Net profit** goes all the way: it also takes off the accounting wear of your equipment (depreciation), the interest on your loans and the company's tax. It is the profit, or loss, on the bottom line."
        ),
        "Why the buyer prefers EBITDA: your loans and your equipment are yours, not theirs. They will have their own loan. EBITDA shows what the activity generates, however it is financed.",
        "So a low net profit does not rule out a good EBITDA."
      )
    },
    keywords: {
      fr: [
        "resultat net",
        "benefice",
        "mon benefice",
        "benefice net",
        "difference entre ebe et resultat",
        "resultat ou ebe",
        "amortissements",
        "amortissement",
        "derniere ligne",
        "perte",
        "deficit",
        "je fais du benefice",
        "resultat de l exercice"
      ],
      en: [
        "net profit",
        "net income",
        "net result",
        "bottom line",
        "difference between ebitda and profit",
        "profit or ebitda",
        "depreciation",
        "my profit",
        "loss",
        "making a loss",
        "profit after tax",
        "net earnings"
      ]
    },
    related: ["ebe", "bilan-compte-resultat", "mauvais-chiffres"]
  },
  {
    id: "bilan-compte-resultat",
    step: 2,
    question: { fr: "Bilan, compte de r\xE9sultat : o\xF9 regarder ?", en: "Balance sheet, income statement: where do I look?" },
    answer: {
      fr: p(
        "Chaque ann\xE9e, votre expert-comptable vous remet un dossier. Il contient deux documents \xE0 ne pas confondre.",
        ul(
          "Le **compte de r\xE9sultat** raconte l'ann\xE9e : ce qui est rentr\xE9 (les \xAB produits \xBB) et ce qui est sorti (les \xAB charges \xBB). C'est l\xE0 que vous lisez votre chiffre d'affaires, en haut, et votre r\xE9sultat, en bas.",
          "Le **bilan** est une photo \xE0 la date de cl\xF4ture : ce que l'entreprise poss\xE8de (mat\xE9riel, stock, argent en banque) et ce qu'elle doit (emprunts, fournisseurs, charges \xE0 payer)."
        ),
        "Pour une vente, le repreneur lit d'abord le compte de r\xE9sultat, pour juger l'activit\xE9. Le bilan compte surtout si vous vendez les parts de la soci\xE9t\xE9, puisqu'il reprend alors aussi ses dettes.",
        "Si vous ne retrouvez pas ces documents, votre expert-comptable peut vous les renvoyer."
      ),
      en: p(
        "Each year your accountant gives you a file. It holds two documents that should not be confused.",
        ul(
          "The **income statement** (compte de r\xE9sultat) tells the story of the year: what came in and what went out. This is where you read your revenue, at the top, and your result, at the bottom.",
          "The **balance sheet** (bilan) is a snapshot on the closing date: what the business owns (equipment, stock, money in the bank) and what it owes (loans, suppliers, charges due)."
        ),
        "For a sale, the buyer reads the income statement first, to judge the activity. The balance sheet matters most if you sell the company's shares, since the buyer then takes on its debts too.",
        "If you can't find these documents, your accountant can send them again."
      )
    },
    keywords: {
      fr: [
        "bilan",
        "mon bilan",
        "compte de resultat",
        "lire mon bilan",
        "ou regarder",
        "ou trouver mes chiffres",
        "liasse fiscale",
        "liasse",
        "comptes annuels",
        "actif et passif",
        "produits et charges",
        "bilan comptable",
        "documents comptables"
      ],
      en: [
        "balance sheet",
        "income statement",
        "profit and loss",
        "p and l",
        "read my accounts",
        "where to look",
        "where to find my figures",
        "annual accounts",
        "financial statements",
        "assets and liabilities",
        "my accounts",
        "accounting documents"
      ]
    },
    related: ["chiffre-affaires", "trouver-ebe", "trois-annees"]
  },
  {
    id: "marge",
    step: 2,
    question: { fr: "C'est quoi la marge ?", en: "What is the margin?" },
    answer: {
      fr: p(
        "La **marge**, c'est ce qu'il vous reste sur une vente une fois pay\xE9 ce que vous avez achet\xE9 pour la r\xE9aliser.",
        "Exemple : une fleuriste vend un bouquet 50 \u20AC hors taxes. Les fleurs lui ont co\xFBt\xE9 20 \u20AC. Sa marge sur ce bouquet est de 30 \u20AC.",
        "Attention \xE0 ne pas la confondre avec le b\xE9n\xE9fice : avec ces 30 \u20AC, il faut encore payer le loyer, les salaires et les charges. Ce qui reste apr\xE8s tout cela, c'est l'EBE.",
        "Le repreneur regarde si votre marge est **stable** d'une ann\xE9e \xE0 l'autre. Une marge qui baisse lui fait penser que vos achats co\xFBtent plus cher ou que vous avez d\xFB baisser vos prix : pr\xE9parez l'explication."
      ),
      en: p(
        "The **margin** is what is left on a sale once you have paid for what you bought to make it.",
        "Example: a florist sells a bouquet for \u20AC50 excluding VAT. The flowers cost her \u20AC20. Her margin on that bouquet is \u20AC30.",
        "Don't confuse it with profit: out of those \u20AC30 she still has to pay rent, wages and running costs. What is left after all that is EBITDA.",
        "The buyer checks whether your margin is **stable** from year to year. A falling margin suggests your purchases cost more or you had to cut prices: have the explanation ready."
      )
    },
    keywords: {
      fr: [
        "marge",
        "ma marge",
        "c est quoi la marge",
        "marge brute",
        "marge commerciale",
        "taux de marge",
        "coefficient",
        "prix d achat",
        "cout des marchandises",
        "cout d achat",
        "marge sur les ventes",
        "marge qui baisse"
      ],
      en: [
        "margin",
        "my margin",
        "what is the margin",
        "gross margin",
        "markup",
        "mark up",
        "margin rate",
        "cost of goods",
        "purchase cost",
        "margin on sales",
        "falling margin",
        "gross profit"
      ]
    },
    related: ["ebe", "chiffre-affaires", "resultat-net"]
  },
  {
    id: "trois-annees",
    step: 2,
    question: { fr: "Pourquoi trois ann\xE9es de chiffres ?", en: "Why three years of figures?" },
    answer: {
      fr: p(
        "Parce qu'une seule ann\xE9e ne prouve rien : elle peut avoir \xE9t\xE9 exceptionnelle, en bien ou en mal. Avec trois ann\xE9es, le repreneur et sa banque voient une **tendance** : l'activit\xE9 monte, tient ou recule.",
        ul(
          "Des chiffres **r\xE9guliers** rassurent et soutiennent votre prix.",
          "Une **hausse** est un argument de vente : dites \xE0 quoi elle est due.",
          "Une **baisse** n'est pas \xE9liminatoire si vous l'expliquez simplement : travaux dans la rue, arr\xEAt maladie, horaires r\xE9duits."
        ),
        "Si votre affaire a moins de trois ans, vous montrez ce que vous avez : dites-le clairement dans l'annonce.",
        "Rassemblez d\xE8s maintenant vos trois derniers bilans."
      ),
      en: p(
        "Because a single year proves nothing: it may have been exceptional, for better or worse. With three years, the buyer and their bank see a **trend**: the business is growing, holding or slipping.",
        ul(
          "**Steady** figures reassure and support your price.",
          "A **rise** is a selling point: say what caused it.",
          "A **fall** does not rule you out if you explain it simply: roadworks, sick leave, shorter opening hours."
        ),
        "If your business is less than three years old, you show what you have: say so clearly in the listing.",
        "Gather your last three sets of annual accounts now."
      )
    },
    keywords: {
      fr: [
        "trois annees",
        "3 ans de chiffres",
        "trois derniers bilans",
        "3 derniers bilans",
        "pourquoi trois ans",
        "pourquoi 3 ans",
        "combien d annees de bilans",
        "historique",
        "tendance",
        "evolution du chiffre",
        "moins de trois ans",
        "affaire recente",
        "je viens d ouvrir"
      ],
      en: [
        "three years",
        "3 years of figures",
        "last three years",
        "three years of accounts",
        "why three years",
        "why 3 years",
        "how many years of accounts",
        "track record",
        "trend",
        "history of figures",
        "less than three years",
        "new business",
        "recently opened"
      ]
    },
    related: ["bilan-compte-resultat", "mauvais-chiffres", "liste-documents"]
  },
  {
    id: "mauvais-chiffres",
    step: 2,
    question: { fr: "Mes chiffres ne sont pas bons : puis-je vendre ?", en: "My figures aren't good: can I still sell?" },
    answer: {
      fr: p(
        "Oui. Une affaire qui gagne peu se vend aussi, mais pas pour les m\xEAmes raisons ni au m\xEAme prix.",
        "Quand l'EBE est faible ou nul, le repreneur n'ach\xE8te pas une rentabilit\xE9 : il ach\xE8te un **emplacement**, un **bail**, du **mat\xE9riel**, une client\xE8le \xE0 relancer. Le prix se situe alors plut\xF4t vers le bas des rep\xE8res habituels, parfois en dessous.",
        ul(
          "Expliquez la cause sans d\xE9tour : sant\xE9, travaux, horaires r\xE9duits, manque de temps.",
          "Montrez ce qu'un repreneur pourrait faire de plus : ouvrir un jour de plus, vendre en ligne, \xE9largir la gamme.",
          "Ne maquillez rien : tout se v\xE9rifie pendant l'audit, et la confiance perdue ne revient pas."
        ),
        "Faites le point avec votre expert-comptable sur ce qui est r\xE9ellement vendable."
      ),
      en: p(
        "Yes. A business that earns little can be sold too, but not for the same reasons or at the same price.",
        "When EBITDA is low or nil, the buyer is not buying profitability: they are buying a **location**, a **lease**, **equipment**, a customer base to revive. The price then sits towards the bottom of the usual benchmarks, sometimes below.",
        ul(
          "Explain the cause plainly: health, roadworks, shorter hours, lack of time.",
          "Show what a buyer could add: opening one more day, selling online, widening the range.",
          "Don't dress anything up: everything is checked during the buyer's audit, and lost trust does not come back."
        ),
        "Review with your accountant what can really be sold."
      )
    },
    keywords: {
      fr: [
        "mes chiffres ne sont pas bons",
        "mauvais chiffres",
        "chiffres en baisse",
        "mon ca baisse",
        "je perds de l argent",
        "pas rentable",
        "ebe negatif",
        "ebe nul",
        "je ne gagne rien",
        "affaire en difficulte",
        "ca marche moins bien",
        "mauvaise annee",
        "en perte",
        "invendable"
      ],
      en: [
        "my figures are not good",
        "bad figures",
        "poor figures",
        "falling revenue",
        "i am losing money",
        "not profitable",
        "negative ebitda",
        "no profit",
        "struggling business",
        "business is slow",
        "bad year",
        "unsellable",
        "can i still sell"
      ]
    },
    related: ["facteurs-prix", "trois-annees", "estimer-prix"]
  },
  // ───────────────────────── Étape 3 — Estimer mon prix ─────────────────────────
  {
    id: "etape-3",
    step: 3,
    question: { fr: "\xC9tape 3 : estimer mon prix de vente", en: "Step 3: estimate my selling price" },
    answer: {
      fr: p(
        "L'objectif de cette \xE9tape : une **fourchette r\xE9aliste**, pas un prix au centime. Elle vous \xE9vite deux pi\xE8ges : demander trop et n'avoir aucun appel, ou demander trop peu et le regretter.",
        ul(
          "Munissez-vous de votre chiffre d'affaires et, si possible, de votre EBE.",
          "Je calcule une fourchette avec les deux m\xE9thodes d'usage pour votre m\xE9tier.",
          "Vous l'ajustez selon vos points forts et vos points faibles : emplacement, bail, mat\xE9riel, r\xE9gularit\xE9.",
          "Vous la faites valider par votre expert-comptable avant de l'afficher."
        ),
        "Ce sont des ordres de grandeur, pas une expertise. Voulez-vous que nous fassions l'estimation maintenant ? Trois ou quatre questions suffisent."
      ),
      en: p(
        "The aim of this step: a **realistic range**, not a price to the last euro. It saves you from two traps: asking too much and getting no calls, or asking too little and regretting it.",
        ul(
          "Have your revenue to hand and, if possible, your EBITDA.",
          "I work out a range using the two customary methods for your trade.",
          "You adjust it for your strengths and weaknesses: location, lease, equipment, consistency.",
          "You have it checked by your accountant before publishing it."
        ),
        "These are rough guides, not a formal valuation. Shall we do the estimate now? Three or four questions are enough."
      )
    },
    keywords: {
      fr: [
        "estimer mon prix de vente",
        "etape 3",
        "etape trois",
        "combien ca vaut",
        "combien vaut mon commerce",
        "combien vaut mon affaire",
        "ca vaut combien",
        "estimation",
        "estimer",
        "valeur de mon commerce",
        "prix de vente",
        "a quel prix vendre",
        "evaluer mon affaire",
        "fourchette de prix",
        "prix"
      ],
      en: [
        "estimate my selling price",
        "step 3",
        "step three",
        "how much is it worth",
        "how much is my business worth",
        "what is my shop worth",
        "valuation",
        "estimate",
        "value of my business",
        "selling price",
        "asking price",
        "what price should i ask",
        "price range",
        "price"
      ]
    },
    related: ["estimer-prix", "facteurs-prix", "prix-trop-haut"],
    suggestFlow: "estimate"
  },
  {
    id: "estimer-prix",
    step: 3,
    question: { fr: "Comment estime-t-on un prix ?", en: "How is a price estimated?" },
    answer: {
      fr: p(
        "Pour un petit commerce, on croise deux m\xE9thodes simples.",
        ul(
          "**Un pourcentage du chiffre d'affaires**, selon le m\xE9tier. Rep\xE8res d'usage : une boulangerie se situe souvent entre 60 et 110 % de son chiffre d'affaires annuel, un restaurant entre 50 et 100 %, un salon de coiffure entre 50 et 90 %, un garage entre 30 et 60 %.",
          "**Un multiple de l'EBE** : ce que l'affaire rapporte, multipli\xE9 par un nombre d'ann\xE9es. Pour beaucoup de petites affaires, le rep\xE8re tourne autour de 3 \xE0 5 fois l'EBE."
        ),
        "Exemple : une boulangerie \xE0 300 000 \u20AC de chiffre d'affaires et 60 000 \u20AC d'EBE. La premi\xE8re m\xE9thode donne 180 000 \xE0 330 000 \u20AC, la seconde 180 000 \xE0 300 000 \u20AC. La zone commune, 180 000 \xE0 300 000 \u20AC, est un bon point de d\xE9part.",
        "Ce sont des usages indicatifs, pas un prix : faites valider le v\xF4tre par votre expert-comptable."
      ),
      en: p(
        "For a small business, two simple methods are cross-checked.",
        ul(
          "**A percentage of revenue**, depending on the trade. Customary French benchmarks: a bakery often sits between 60 and 110% of its annual revenue, a restaurant between 50 and 100%, a hair salon between 50 and 90%, a garage between 30 and 60%.",
          "**A multiple of EBITDA**: what the business earns, multiplied by a number of years. For many small businesses the benchmark is around 3 to 5 times EBITDA."
        ),
        "Example: a bakery with \u20AC300,000 in revenue and \u20AC60,000 in EBITDA. The first method gives \u20AC180,000 to \u20AC330,000, the second \u20AC180,000 to \u20AC300,000. The overlap, \u20AC180,000 to \u20AC300,000, is a good starting point.",
        "These are indicative customs, not a price: have yours checked by your accountant."
      )
    },
    keywords: {
      fr: [
        "comment estimer",
        "comment on estime un prix",
        "comment calculer le prix",
        "methode d estimation",
        "methodes de valorisation",
        "valorisation",
        "multiple d ebe",
        "multiple",
        "pourcentage du chiffre d affaires",
        "bareme",
        "combien de fois l ebe",
        "calcul du prix",
        "formule de calcul",
        "comment est calcule le prix"
      ],
      en: [
        "how to estimate",
        "how is a price estimated",
        "how to calculate the price",
        "valuation method",
        "valuation methods",
        "ebitda multiple",
        "multiple",
        "percentage of revenue",
        "percentage of turnover",
        "rule of thumb",
        "how many times ebitda",
        "price calculation",
        "pricing formula",
        "how is the price worked out"
      ]
    },
    related: ["facteurs-prix", "ebe", "prix-trop-haut"],
    suggestFlow: "estimate"
  },
  {
    id: "facteurs-prix",
    step: 3,
    question: { fr: "Qu'est-ce qui fait monter ou baisser le prix ?", en: "What pushes the price up or down?" },
    answer: {
      fr: p(
        "La fourchette donne un cadre ; ce qui suit vous place en haut ou en bas.",
        "Ce qui tire le prix **vers le haut** :",
        ul(
          "un bon emplacement et un bail solide, \xE0 loyer raisonnable ;",
          "des r\xE9sultats r\xE9guliers sur plusieurs ann\xE9es, et une bonne rentabilit\xE9 ;",
          "du mat\xE9riel en bon \xE9tat, une \xE9quipe en place ;",
          "une affaire qui tourne sans d\xE9pendre uniquement de vous."
        ),
        "Ce qui le tire **vers le bas** :",
        ul(
          "un bail qui se termine bient\xF4t ou un loyer lourd ;",
          "des chiffres en baisse ou irr\xE9guliers ;",
          "du mat\xE9riel \xE0 remplacer, des travaux \xE0 pr\xE9voir ;",
          "un dirigeant qui ne se verse pas de salaire : le repreneur en comptera un."
        ),
        "Listez deux points forts et deux points faibles : c'est aussi ce que vous direz en n\xE9gociation."
      ),
      en: p(
        "The range gives a frame; the following puts you at the top or the bottom of it.",
        "What pulls the price **up**:",
        ul(
          "a good location and a solid lease at a reasonable rent;",
          "steady results over several years and good profitability;",
          "equipment in good condition, a team in place;",
          "a business that runs without depending on you alone."
        ),
        "What pulls it **down**:",
        ul(
          "a lease ending soon or a heavy rent;",
          "falling or irregular figures;",
          "equipment to replace, works to plan for;",
          "an owner who takes no salary: the buyer will count one."
        ),
        "List two strengths and two weaknesses: that is also what you will say in negotiation."
      )
    },
    keywords: {
      fr: [
        "ce qui fait monter le prix",
        "ce qui fait baisser le prix",
        "monter ou baisser",
        "augmenter mon prix",
        "vendre plus cher",
        "pourquoi mon prix est bas",
        "criteres de prix",
        "emplacement",
        "bon emplacement",
        "etat du materiel",
        "materiel",
        "loyer eleve",
        "ce qui compte dans le prix",
        "decote"
      ],
      en: [
        "what pushes the price up",
        "what lowers the price",
        "up or down",
        "increase my price",
        "sell for more",
        "why is my price low",
        "price factors",
        "location",
        "good location",
        "condition of equipment",
        "equipment",
        "high rent",
        "what affects the price",
        "discount on price"
      ]
    },
    related: ["estimer-prix", "rendre-attirante", "bail-commercial"]
  },
  {
    id: "fonds-bail-murs",
    step: 3,
    question: { fr: "Fonds de commerce, droit au bail, murs : quelle diff\xE9rence ?", en: "Business, lease rights, premises: what is the difference?" },
    answer: {
      fr: p(
        "Trois choses diff\xE9rentes, que l'on confond souvent.",
        ul(
          "Les **murs** : le local lui-m\xEAme, l'immobilier. Vous en \xEAtes propri\xE9taire, ou bien locataire.",
          "Le **droit au bail** : le droit d'occuper le local gr\xE2ce \xE0 votre bail commercial. Il a une valeur, surtout dans une rue recherch\xE9e, et peut se vendre seul si votre bail le permet : le repreneur y installe alors une autre activit\xE9.",
          "Le **fonds de commerce** : votre activit\xE9 tout enti\xE8re. La client\xE8le, l'enseigne, le mat\xE9riel, et le droit au bail avec."
        ),
        "Le plus souvent, un commer\xE7ant locataire vend son fonds de commerce. S'il poss\xE8de aussi les murs, il peut les vendre en plus, ou les garder et les louer au repreneur.",
        "Dites clairement dans votre annonce ce qui est \xE0 vendre, et faites le choix avec votre expert-comptable ou votre notaire."
      ),
      en: p(
        "Three different things that are often confused.",
        ul(
          "The **premises** (les murs): the property itself. You either own it or rent it.",
          "The **lease rights** (droit au bail): the right to occupy the premises under your French commercial lease. It has a value, especially on a sought-after street, and can be sold on its own if your lease allows it: the buyer then sets up a different activity there.",
          "The **business** (fonds de commerce): your whole activity. Customers, trading name, equipment, and the lease rights with it."
        ),
        "Most often, a shopkeeper who rents sells the business. If they also own the premises, they can sell them as well, or keep them and rent them to the buyer.",
        "Say clearly in your listing what is for sale, and make the choice with your accountant or your notaire (French notary)."
      )
    },
    keywords: {
      fr: [
        "fonds de commerce",
        "fond de commerce",
        "fdc",
        "droit au bail",
        "pas de porte",
        "les murs",
        "vendre les murs",
        "murs commerciaux",
        "difference fonds et murs",
        "je suis proprietaire du local",
        "je suis locataire",
        "garder les murs",
        "louer les murs",
        "immobilier"
      ],
      en: [
        "fonds de commerce",
        "goodwill",
        "lease rights",
        "key money",
        "the premises",
        "sell the premises",
        "commercial property",
        "difference between business and premises",
        "i own the building",
        "i rent the premises",
        "keep the premises",
        "rent out the premises",
        "real estate"
      ]
    },
    related: ["fonds-ou-parts", "bail-commercial", "facteurs-prix"]
  },
  {
    id: "fonds-ou-parts",
    step: 3,
    question: { fr: "Vendre le fonds ou les parts de ma soci\xE9t\xE9 ?", en: "Sell the business or the shares of my company?" },
    answer: {
      fr: p(
        "Cette question ne se pose que si vous exercez en soci\xE9t\xE9 (SARL, SAS, EURL\u2026). Il y a alors deux fa\xE7ons de vendre.",
        ul(
          "**Vendre le fonds de commerce** : la soci\xE9t\xE9 vend son activit\xE9 (client\xE8le, enseigne, mat\xE9riel, bail). Le repreneur repart sur une base neuve ; la soci\xE9t\xE9, elle, reste \xE0 vous, avec son argent et ses dettes.",
          "**Vendre les parts** (ou les actions) : vous vendez la soci\xE9t\xE9 enti\xE8re. Le repreneur la reprend avec tout son pass\xE9 : contrats, comptes en banque, mais aussi dettes. C'est pourquoi il demande alors une garantie d'actif et de passif."
        ),
        "Le choix change l'imp\xF4t que vous paierez, les d\xE9marches et ce que vous encaissez r\xE9ellement. Il n'y a pas de bonne r\xE9ponse g\xE9n\xE9rale : c'est une d\xE9cision \xE0 prendre avec votre expert-comptable, chiffres en main."
      ),
      en: p(
        "This question only arises if you trade through a company (SARL, SAS, EURL\u2026). There are then two ways to sell.",
        ul(
          "**Sell the business** (fonds de commerce): the company sells its activity (customers, trading name, equipment, lease). The buyer starts on a clean base; the company stays yours, with its cash and its debts.",
          "**Sell the shares**: you sell the whole company. The buyer takes it with its entire past: contracts, bank accounts, but also debts. That is why they then ask for a warranty on assets and liabilities."
        ),
        "The choice changes the tax you will pay, the formalities and what you actually receive. There is no general right answer: it is a decision to make with your accountant, figures in hand."
      )
    },
    keywords: {
      fr: [
        "fonds ou parts",
        "vendre les parts",
        "parts sociales",
        "vendre mes parts",
        "vendre la societe",
        "cession de parts",
        "cession de titres",
        "actions",
        "vendre mes actions",
        "sarl",
        "sas",
        "eurl",
        "sasu",
        "titres de la societe"
      ],
      en: [
        "business or shares",
        "sell the shares",
        "sell my shares",
        "share sale",
        "asset sale",
        "asset deal",
        "share deal",
        "sell the company",
        "company shares",
        "sarl",
        "sas",
        "eurl",
        "stock sale"
      ]
    },
    related: ["garantie-actif-passif", "fonds-bail-murs", "fiscalite-vente"]
  },
  {
    id: "stock",
    step: 3,
    question: { fr: "Et mon stock, il est compris dans le prix ?", en: "Is my stock included in the price?" },
    answer: {
      fr: p(
        "Le plus souvent, non : le **stock** (vos marchandises et mati\xE8res premi\xE8res en r\xE9serve) se compte **\xE0 part**, en plus du prix de l'affaire.",
        "Pourquoi : il change tous les jours. On fait donc un inventaire avec le repreneur juste avant la signature, et il paie ce qui est r\xE9ellement l\xE0, en g\xE9n\xE9ral \xE0 votre prix d'achat.",
        ul(
          "Seules les marchandises **vendables** sont reprises : pas les invendus, les articles ab\xEEm\xE9s ou p\xE9rim\xE9s.",
          "Indiquez dans l'annonce \xAB stock en sus \xBB avec un ordre de grandeur, pour \xE9viter une mauvaise surprise au repreneur.",
          "\xC9vitez de gonfler votre stock avant la vente : le repreneur peut refuser d'en reprendre une partie."
        ),
        "La fa\xE7on de le chiffrer s'\xE9crit dans l'acte : voyez-la avec votre conseil."
      ),
      en: p(
        "Most often, no: **stock** (the goods and raw materials you hold in reserve) is counted **separately**, on top of the price of the business.",
        "Why: it changes every day. So you take an inventory with the buyer just before signing, and they pay for what is really there, generally at your purchase price.",
        ul(
          "Only **sellable** goods are taken over: not unsold lines, damaged or out-of-date items.",
          'State "stock in addition" in your listing with a rough amount, so the buyer gets no nasty surprise.',
          "Avoid building up stock before the sale: the buyer may refuse to take part of it."
        ),
        "How it is valued is written into the deed: go over it with your adviser."
      )
    },
    keywords: {
      fr: [
        "stock",
        "mon stock",
        "le stock est il compris",
        "stock en sus",
        "stock compris",
        "inventaire",
        "marchandises",
        "matieres premieres",
        "reprise du stock",
        "invendus",
        "valeur du stock",
        "stock en plus du prix"
      ],
      en: [
        "stock",
        "my stock",
        "inventory",
        "is stock included",
        "stock in addition",
        "stock included",
        "stocktake",
        "goods",
        "raw materials",
        "taking over the stock",
        "unsold items",
        "stock value"
      ]
    },
    related: ["estimer-prix", "compromis-acte", "bonne-annonce"]
  },
  {
    id: "prix-trop-haut",
    step: 3,
    question: { fr: "Mon prix est-il trop haut ?", en: "Is my price too high?" },
    answer: {
      fr: p(
        "Quelques signes ne trompent pas :",
        ul(
          "votre annonce est vue mais **personne ne vous \xE9crit** ;",
          "les repreneurs visitent, puis **ne donnent plus de nouvelles** ;",
          "les offres re\xE7ues sont toutes **tr\xE8s en dessous** de votre prix ;",
          "votre prix d\xE9passe nettement les rep\xE8res d'usage de votre m\xE9tier."
        ),
        "Souvenez-vous que le repreneur emprunte : sa banque v\xE9rifie que l'EBE de votre affaire suffit \xE0 rembourser. Un prix qui ne \xAB passe \xBB pas en banque ne trouvera pas preneur, quelle que soit la valeur sentimentale de l'affaire.",
        "Un prix trop haut au d\xE9part n'est pas sans effet : une annonce qui tra\xEEne finit par inqui\xE9ter. Mieux vaut un prix juste d\xE8s le d\xE9but.",
        "Refaites l'estimation avec vos derniers chiffres, puis parlez-en \xE0 votre expert-comptable."
      ),
      en: p(
        "A few signs are hard to miss:",
        ul(
          "your listing is viewed but **nobody writes to you**;",
          "buyers visit, then **go quiet**;",
          "the offers you receive are all **well below** your price;",
          "your price is clearly above the customary benchmarks for your trade."
        ),
        "Remember that the buyer borrows: their bank checks that your business's EBITDA is enough to repay the loan. A price the bank won't back will not find a taker, whatever the sentimental value of the business.",
        "Starting too high has a cost: a listing that lingers ends up worrying people. A fair price from the start is better.",
        "Redo the estimate with your latest figures, then talk it over with your accountant."
      )
    },
    keywords: {
      fr: [
        "mon prix est il trop haut",
        "prix trop haut",
        "prix trop eleve",
        "trop cher",
        "je demande trop",
        "personne ne m appelle",
        "aucun contact",
        "pas de reponse",
        "aucune offre",
        "mon annonce ne marche pas",
        "baisser mon prix",
        "faut il baisser le prix",
        "surevalue",
        "aucune visite"
      ],
      en: [
        "is my price too high",
        "price too high",
        "too expensive",
        "overpriced",
        "asking too much",
        "nobody calls me",
        "no enquiries",
        "no replies",
        "no offers",
        "my listing is not working",
        "lower my price",
        "should i drop the price",
        "overvalued",
        "no viewings"
      ]
    },
    related: ["estimer-prix", "marge-negociation", "bonne-annonce"]
  },
  {
    id: "marge-negociation",
    step: 3,
    question: { fr: "Quelle marge de n\xE9gociation pr\xE9voir ?", en: "How much room should I leave for negotiation?" },
    answer: {
      fr: p(
        "Presque tous les repreneurs n\xE9gocient : c'est normal, et ce n'est pas un manque de respect. Pr\xE9voyez-le sans en faire trop.",
        ul(
          "Fixez d'abord, pour vous seul, votre **prix plancher** : celui en dessous duquel vous pr\xE9f\xE9rez ne pas vendre.",
          "Affichez un prix **un peu au-dessus**, qui reste dans la fourchette de votre m\xE9tier. Une marge trop large fait fuir avant m\xEAme le premier message.",
          "Pr\xE9parez ce que vous pouvez donner \xE0 la place d'une baisse : le mat\xE9riel, un accompagnement plus long, une date qui arrange le repreneur.",
          "Demandez toujours **pourquoi** on vous propose moins : la raison se discute souvent mieux que le chiffre."
        ),
        "\xC9crivez votre prix plancher quelque part avant le premier rendez-vous. Sur le moment, on c\xE8de plus facilement."
      ),
      en: p(
        "Almost every buyer negotiates: that is normal, and not a lack of respect. Plan for it without overdoing it.",
        ul(
          "First set, for yourself only, your **floor price**: the one below which you would rather not sell.",
          "Publish a price **slightly above**, still within your trade's range. Too wide a margin scares buyers off before the first message.",
          "Prepare what you can give instead of a price cut: equipment, a longer handover, a date that suits the buyer.",
          "Always ask **why** they are offering less: the reason is often easier to discuss than the number."
        ),
        "Write your floor price down somewhere before the first meeting. In the moment, people give way more easily."
      )
    },
    keywords: {
      fr: [
        "marge de negociation",
        "negociation du prix",
        "prix plancher",
        "prix minimum",
        "combien de marge",
        "il veut negocier",
        "on me propose moins",
        "baisse de prix",
        "rabais",
        "remise",
        "prix affiche",
        "prix de depart",
        "marchander"
      ],
      en: [
        "room for negotiation",
        "negotiation margin",
        "price negotiation",
        "floor price",
        "minimum price",
        "how much room",
        "they want to negotiate",
        "offered less",
        "price cut",
        "haggle",
        "listed price",
        "starting price",
        "bargain"
      ]
    },
    related: ["lire-offre", "prix-trop-haut", "etape-7"]
  },
  // ───────────────────────── Étape 4 — Créer mon annonce ─────────────────────────
  {
    id: "etape-4",
    step: 4,
    question: { fr: "\xC9tape 4 : cr\xE9er mon annonce", en: "Step 4: create my listing" },
    answer: {
      fr: p(
        "Votre annonce, c'est votre vitrine aupr\xE8s des repreneurs. Elle doit donner envie d'en savoir plus, sans tout d\xE9voiler.",
        ul(
          "D\xE9crivez l'affaire simplement : le m\xE9tier, le lieu, ce qui la rend int\xE9ressante.",
          "Indiquez vos chiffres principaux et votre prix.",
          "Ajoutez quelques photos nettes.",
          "Choisissez ce que vous montrez : chiffres d\xE9taill\xE9s partag\xE9s ou non, num\xE9ro SIRET masqu\xE9 ou non."
        ),
        "Publier une annonce sur Globly est gratuit. Voulez-vous que nous la r\xE9digions ensemble ? Je vous pose les questions une par une et je pr\xE9pare le texte."
      ),
      en: p(
        "Your listing is your shop window for buyers. It should make them want to know more, without revealing everything.",
        ul(
          "Describe the business simply: the trade, the place, what makes it interesting.",
          "Give your main figures and your price.",
          "Add a few sharp photos.",
          "Choose what you show: detailed figures shared or not, SIRET number (French business ID) hidden or not."
        ),
        "Publishing a listing on Globly is free. Shall we write it together? I ask you the questions one at a time and prepare the text."
      )
    },
    keywords: {
      fr: [
        "creer mon annonce",
        "etape 4",
        "etape quatre",
        "faire une annonce",
        "publier une annonce",
        "deposer une annonce",
        "mettre en vente",
        "mettre mon commerce en vente",
        "rediger mon annonce",
        "ecrire mon annonce",
        "nouvelle annonce",
        "aide moi a creer mon annonce",
        "passer une annonce",
        "annonce"
      ],
      en: [
        "create my listing",
        "step 4",
        "step four",
        "make a listing",
        "publish a listing",
        "post a listing",
        "put up for sale",
        "list my business",
        "write my listing",
        "new listing",
        "help me create my listing",
        "place an ad",
        "listing"
      ]
    },
    related: ["bonne-annonce", "photos-annonce", "afficher-chiffres"],
    suggestFlow: "listing"
  },
  {
    id: "bonne-annonce",
    step: 4,
    question: { fr: "Que mettre dans une bonne annonce ?", en: "What goes into a good listing?" },
    answer: {
      fr: p(
        "Une bonne annonce r\xE9pond aux questions que le repreneur se pose dans les trente premi\xE8res secondes.",
        ul(
          "**Quoi et o\xF9** : le m\xE9tier, la ville ou le quartier, la surface, le nombre de places ou de postes de travail.",
          "**Ce que \xE7a rapporte** : le chiffre d'affaires, et l'EBE si vous choisissez de le montrer.",
          "**Le local** : le loyer, l'\xE9tat des lieux, ce qui est \xE0 vendre (fonds seul, ou murs aussi).",
          "**L'\xE9quipe et le mat\xE9riel** : qui reste, ce qui est compris.",
          "**Pourquoi vous vendez** et ce qu'un repreneur pourrait d\xE9velopper.",
          "**Le prix**, avec le stock annonc\xE9 \xE0 part s'il y en a."
        ),
        "\xC9crivez comme vous parlez \xE0 un client : des phrases simples, des faits, pas de superlatifs. Une annonce honn\xEAte attire des repreneurs s\xE9rieux."
      ),
      en: p(
        "A good listing answers the questions a buyer asks in the first thirty seconds.",
        ul(
          "**What and where**: the trade, the town or district, the floor area, the number of seats or workstations.",
          "**What it earns**: revenue, and EBITDA if you choose to show it.",
          "**The premises**: the rent, their condition, what is for sale (business only, or premises too).",
          "**Team and equipment**: who stays, what is included.",
          "**Why you are selling** and what a buyer could develop.",
          "**The price**, with stock stated separately if there is any."
        ),
        "Write the way you speak to a customer: simple sentences, facts, no superlatives. An honest listing attracts serious buyers."
      )
    },
    keywords: {
      fr: [
        "que mettre dans une annonce",
        "bonne annonce",
        "quoi ecrire dans l annonce",
        "contenu de l annonce",
        "description de l annonce",
        "titre de l annonce",
        "texte de l annonce",
        "annonce qui attire",
        "ameliorer mon annonce",
        "exemple d annonce",
        "modele d annonce",
        "que dire dans l annonce"
      ],
      en: [
        "what to put in a listing",
        "good listing",
        "what to write in the listing",
        "listing content",
        "listing description",
        "listing title",
        "listing text",
        "attractive listing",
        "improve my listing",
        "listing example",
        "listing template",
        "what to say in the ad"
      ]
    },
    related: ["photos-annonce", "afficher-chiffres", "anonymat-siret"],
    suggestFlow: "listing"
  },
  {
    id: "photos-annonce",
    step: 4,
    question: { fr: "Quelles photos mettre ?", en: "Which photos should I use?" },
    answer: {
      fr: p(
        "Les photos d\xE9cident souvent du premier clic. Pas besoin d'un photographe : un t\xE9l\xE9phone et de la lumi\xE8re suffisent.",
        ul(
          "Photographiez **de jour**, local rang\xE9 et propre, lumi\xE8res allum\xE9es.",
          "Montrez **l'int\xE9rieur** : la salle, le comptoir, le laboratoire, l'atelier, le mat\xE9riel principal.",
          "Tenez le t\xE9l\xE9phone **\xE0 l'horizontale** et bien droit.",
          "\xC9vitez les **visages** de vos clients et salari\xE9s."
        ),
        "Si vous tenez \xE0 rester discret, ne montrez ni la fa\xE7ade ni l'enseigne, ni rien qui permette de reconna\xEEtre le lieu : restez sur l'int\xE9rieur et le mat\xE9riel.",
        "Quatre ou cinq bonnes photos valent mieux que quinze moyennes."
      ),
      en: p(
        "Photos often decide the first click. You don't need a photographer: a phone and good light are enough.",
        ul(
          "Shoot **in daylight**, with the place tidy and clean and the lights on.",
          "Show **the inside**: the dining room, the counter, the kitchen, the workshop, the main equipment.",
          "Hold the phone **horizontally** and level.",
          "Avoid the **faces** of your customers and staff."
        ),
        "If you want to stay discreet, show neither the shopfront nor the sign, nor anything that identifies the place: stick to the interior and equipment.",
        "Four or five good photos are better than fifteen average ones."
      )
    },
    keywords: {
      fr: [
        "photos",
        "photo",
        "quelles photos",
        "prendre des photos",
        "photos de l annonce",
        "photo de la facade",
        "photo de la vitrine",
        "images",
        "combien de photos",
        "belles photos",
        "sans photo",
        "photographe"
      ],
      en: [
        "photos",
        "photo",
        "which photos",
        "take photos",
        "listing photos",
        "picture of the shopfront",
        "pictures",
        "images",
        "how many photos",
        "good photos",
        "without photos",
        "photographer"
      ]
    },
    related: ["bonne-annonce", "anonymat-siret", "rendre-attirante"]
  },
  {
    id: "afficher-chiffres",
    step: 4,
    question: { fr: "Faut-il afficher mes chiffres ?", en: "Should I show my figures?" },
    answer: {
      fr: p(
        "Sur Globly, **c'est vous qui choisissez** si vous partagez vos chiffres d\xE9taill\xE9s.",
        "Ce que l'on constate en g\xE9n\xE9ral : un repreneur passe vite sur une annonce sans aucun chiffre, parce qu'il ne peut pas juger si l'affaire correspond \xE0 son budget. Donner au moins un ordre de grandeur du chiffre d'affaires vous \xE9vite aussi des \xE9changes inutiles.",
        "Un bon \xE9quilibre :",
        ul(
          "dans l'annonce, les **grands chiffres** : chiffre d'affaires, prix, et l'EBE si vous \xEAtes \xE0 l'aise ;",
          "dans la **data room**, les documents complets (bilans, bail), r\xE9serv\xE9s aux repreneurs qui ont sign\xE9 un engagement de confidentialit\xE9."
        ),
        "Dans tous les cas, n'affichez que des chiffres exacts : ils seront v\xE9rifi\xE9s."
      ),
      en: p(
        "On Globly, **you choose** whether to share your detailed figures.",
        "What is generally seen: a buyer skips quickly past a listing with no figures at all, because they can't tell whether the business fits their budget. Giving at least a rough revenue figure also saves you pointless exchanges.",
        "A good balance:",
        ul(
          "in the listing, the **headline figures**: revenue, price, and EBITDA if you are comfortable with it;",
          "in the **data room**, the full documents (annual accounts, lease), reserved for buyers who have signed a confidentiality agreement."
        ),
        "In every case, only show exact figures: they will be checked."
      )
    },
    keywords: {
      fr: [
        "afficher mes chiffres",
        "montrer mes chiffres",
        "partager mes chiffres",
        "cacher mes chiffres",
        "chiffres detailles",
        "faut il donner mon ca",
        "donner mes chiffres",
        "chiffres visibles",
        "chiffres dans l annonce",
        "tout le monde voit mes chiffres",
        "masquer mes chiffres",
        "chiffres publics"
      ],
      en: [
        "show my figures",
        "display my figures",
        "share my figures",
        "hide my figures",
        "detailed figures",
        "should i give my revenue",
        "give my numbers",
        "visible figures",
        "figures in the listing",
        "everyone can see my figures",
        "public figures",
        "share my numbers"
      ]
    },
    related: ["anonymat-siret", "data-room", "bonne-annonce"]
  },
  {
    id: "anonymat-siret",
    step: 4,
    question: { fr: "Puis-je rester anonyme ?", en: "Can I stay anonymous?" },
    answer: {
      fr: p(
        "Oui, en grande partie, et beaucoup de c\xE9dants le font.",
        ul(
          "Sur Globly, vous pouvez **masquer votre num\xE9ro SIRET** (le num\xE9ro d'identification de votre \xE9tablissement, qui permettrait de retrouver son nom).",
          "Vous choisissez si vous partagez vos **chiffres d\xE9taill\xE9s**.",
          "Dans le texte, parlez d'une \xAB boulangerie de centre-ville \xBB plut\xF4t que de donner l'enseigne ou la rue.",
          "Choisissez des photos qui ne montrent ni la fa\xE7ade ni l'enseigne."
        ),
        "Gardez en t\xEAte qu'une annonce trop vague attire moins. Le bon r\xE9glage : assez de d\xE9tails pour donner envie, pas assez pour \xEAtre reconnu.",
        "Vous donnerez le nom et l'adresse au repreneur une fois la confiance install\xE9e et l'engagement de confidentialit\xE9 sign\xE9."
      ),
      en: p(
        "Yes, largely, and many sellers do.",
        ul(
          "On Globly you can **hide your SIRET number** (your French business ID, which would let someone find the name).",
          "You choose whether to share your **detailed figures**.",
          'In the text, talk about a "town-centre bakery" rather than giving the shop name or the street.',
          "Pick photos that show neither the shopfront nor the sign."
        ),
        "Bear in mind that a listing that is too vague attracts less. The right setting: enough detail to appeal, not enough to be recognised.",
        "You give the buyer the name and address once trust is established and the confidentiality agreement is signed."
      )
    },
    keywords: {
      fr: [
        "rester anonyme",
        "anonyme",
        "anonymat",
        "masquer mon siret",
        "cacher mon siret",
        "siret",
        "numero siret",
        "siren",
        "annonce anonyme",
        "sans donner mon nom",
        "cacher le nom de mon commerce",
        "on va me reconnaitre",
        "masquer l adresse"
      ],
      en: [
        "stay anonymous",
        "anonymous",
        "anonymity",
        "hide my siret",
        "siret",
        "siret number",
        "siren",
        "anonymous listing",
        "without giving my name",
        "hide my shop name",
        "people will recognise me",
        "hide the address",
        "business id"
      ]
    },
    related: ["discretion", "afficher-chiffres", "nda"]
  },
  {
    id: "gratuit-globly",
    step: 4,
    question: { fr: "Est-ce gratuit sur Globly ?", en: "Is Globly free?" },
    answer: {
      fr: p(
        "Oui : **publier une annonce est gratuit**. La formule gratuite vous donne droit \xE0 une annonce active.",
        "En tant que vendeur, vous ne payez rien non plus pour **recevoir des messages** de repreneurs et **y r\xE9pondre**.",
        "Ce qui est payant reste facultatif :",
        ul(
          "la **mise en avant** de votre annonce : 10 \u20AC pour 30 jours ;",
          "les **formules Pro et Business**, utiles surtout si vous avez plusieurs annonces \xE0 g\xE9rer."
        ),
        "Pour vendre un seul commerce, la formule gratuite suffit pour commencer."
      ),
      en: p(
        "Yes: **publishing a listing is free**. The free plan gives you one active listing.",
        "As a seller, you also pay nothing to **receive messages** from buyers and **reply to them**.",
        "What costs money is optional:",
        ul(
          "**featuring** your listing: \u20AC10 for 30 days;",
          "the **Pro and Business plans**, mainly useful if you have several listings to manage."
        ),
        "To sell a single business, the free plan is enough to get started."
      )
    },
    keywords: {
      fr: [
        "est ce gratuit",
        "c est gratuit",
        "gratuit",
        "gratuite",
        "ca coute combien",
        "combien ca coute de publier",
        "payant",
        "faut il payer",
        "frais",
        "sans payer",
        "annonce gratuite",
        "formule gratuite",
        "prix de l annonce"
      ],
      en: [
        "is it free",
        "free",
        "how much does it cost",
        "cost to publish",
        "do i have to pay",
        "paid",
        "fees",
        "without paying",
        "free listing",
        "free plan",
        "cost of a listing",
        "any charge"
      ]
    },
    related: ["formules-globly", "mise-en-avant", "etape-4"]
  },
  {
    id: "mise-en-avant",
    step: 4,
    question: { fr: "Comment mettre en avant mon annonce ?", en: "How do I feature my listing?" },
    answer: {
      fr: p(
        "Globly propose une **mise en avant** : votre annonce est davantage mise en \xE9vidence pendant 30 jours, pour 10 \u20AC.",
        "C'est une option, pas une obligation. Elle est surtout utile quand votre annonce est d\xE9j\xE0 soign\xE9e : une mise en avant ne rattrape pas un prix trop haut ou une description vide.",
        "Avant de payer, v\xE9rifiez donc trois points gratuits :",
        ul(
          "un prix coh\xE9rent avec les rep\xE8res de votre m\xE9tier ;",
          "des photos nettes ;",
          "un texte qui dit clairement quoi, o\xF9 et combien."
        )
      ),
      en: p(
        "Globly offers a **featured listing**: your listing is given more prominence for 30 days, for \u20AC10.",
        "It is an option, not an obligation. It works best when your listing is already well prepared: featuring does not make up for too high a price or an empty description.",
        "So before paying, check three free things:",
        ul(
          "a price in line with your trade's benchmarks;",
          "sharp photos;",
          "a text that clearly says what, where and how much."
        )
      )
    },
    keywords: {
      fr: [
        "mettre en avant mon annonce",
        "mise en avant",
        "mettre en avant",
        "booster mon annonce",
        "booster",
        "plus de visibilite",
        "visibilite",
        "remonter mon annonce",
        "annonce en tete",
        "sponsoriser",
        "etre vu par plus de repreneurs",
        "en vedette"
      ],
      en: [
        "feature my listing",
        "featured listing",
        "feature",
        "boost my listing",
        "boost",
        "more visibility",
        "visibility",
        "bump my listing",
        "top of the list",
        "sponsor",
        "promote my listing",
        "highlight my listing"
      ]
    },
    related: ["gratuit-globly", "bonne-annonce", "prix-trop-haut"]
  },
  {
    id: "annonce-active",
    step: 4,
    question: { fr: "Comment garder mon annonce active ?", en: "How do I keep my listing active?" },
    answer: {
      fr: p(
        "De temps en temps, Globly vous demande de confirmer que votre affaire est **\xAB toujours en vente \xBB**. Cela se fait depuis votre **tableau de bord**.",
        "Si vous ne confirmez pas, votre annonce est **mise en pause**. Ce n'est pas une sanction : cela \xE9vite aux repreneurs d'\xE9crire pour des affaires d\xE9j\xE0 vendues, et garde votre annonce cr\xE9dible.",
        "Le m\xEAme tableau de bord vous permet de suivre votre annonce.",
        "Un bon r\xE9flexe : y passer r\xE9guli\xE8rement, et en profiter pour mettre \xE0 jour vos chiffres ou vos photos si quelque chose a chang\xE9."
      ),
      en: p(
        'From time to time, Globly asks you to confirm that your business is **"still for sale"**. You do this from your **dashboard**.',
        "If you don't confirm, your listing is **paused**. It is not a penalty: it stops buyers writing about businesses already sold, and keeps your listing credible.",
        "The same dashboard lets you keep track of your listing.",
        "A good habit: drop in regularly, and take the chance to update your figures or photos if something has changed."
      )
    },
    keywords: {
      fr: [
        "garder mon annonce active",
        "annonce active",
        "toujours en vente",
        "annonce en pause",
        "mise en pause",
        "mon annonce a disparu",
        "annonce desactivee",
        "reactiver mon annonce",
        "confirmer mon annonce",
        "tableau de bord",
        "annonce expiree",
        "suivre mon annonce",
        "modifier mon annonce"
      ],
      en: [
        "keep my listing active",
        "active listing",
        "still for sale",
        "listing paused",
        "paused",
        "my listing disappeared",
        "listing deactivated",
        "reactivate my listing",
        "confirm my listing",
        "dashboard",
        "listing expired",
        "track my listing",
        "edit my listing"
      ]
    },
    related: ["mise-en-avant", "bonne-annonce", "contact-repreneur-globly"]
  },
  // ───────────────────────── Étape 5 — Préparer mes documents ─────────────────────────
  {
    id: "etape-5",
    step: 5,
    question: { fr: "\xC9tape 5 : pr\xE9parer mes documents", en: "Step 5: prepare my documents" },
    answer: {
      fr: p(
        "Un repreneur int\xE9ress\xE9 demandera vite des preuves. Avoir le dossier pr\xEAt **avant** montre votre s\xE9rieux et fait gagner du temps \xE0 tout le monde.",
        ul(
          "Rassemblez vos **trois derniers bilans** et votre **bail commercial**.",
          "Ajoutez la liste du mat\xE9riel, les contrats en cours et les informations sur l'\xE9quipe.",
          "D\xE9posez le tout dans la **data room** de votre annonce.",
          "Ne l'ouvrez qu'aux repreneurs qui ont sign\xE9 un **engagement de confidentialit\xE9**."
        ),
        "Commencez par le bail : c'est le document que le repreneur regarde en premier, et celui qui r\xE9serve le plus de surprises."
      ),
      en: p(
        "An interested buyer will soon ask for proof. Having the file ready **beforehand** shows you are serious and saves everyone time.",
        ul(
          "Gather your **last three sets of annual accounts** and your **commercial lease**.",
          "Add the equipment list, current contracts and information about the team.",
          "Put it all in your listing's **data room**.",
          "Open it only to buyers who have signed a **confidentiality agreement**."
        ),
        "Start with the lease: it is the document the buyer looks at first, and the one that holds the most surprises."
      )
    },
    keywords: {
      fr: [
        "preparer mes documents",
        "etape 5",
        "etape cinq",
        "mes documents",
        "mes papiers",
        "le dossier",
        "monter mon dossier",
        "dossier de vente",
        "dossier de cession",
        "paperasse",
        "pieces a fournir",
        "preparer le dossier",
        "documents"
      ],
      en: [
        "prepare my documents",
        "step 5",
        "step five",
        "my documents",
        "my paperwork",
        "the file",
        "build my file",
        "sale file",
        "sales pack",
        "papers to provide",
        "prepare the file",
        "paperwork",
        "documents"
      ]
    },
    related: ["liste-documents", "bail-commercial", "data-room"]
  },
  {
    id: "liste-documents",
    step: 5,
    question: { fr: "Quels documents pr\xE9parer ?", en: "Which documents should I prepare?" },
    answer: {
      fr: p(
        "Voici ce que les repreneurs et leur banque demandent le plus souvent :",
        ul(
          "les **trois derniers bilans** avec leurs comptes de r\xE9sultat ;",
          "le **bail commercial** et ses avenants, avec les derni\xE8res quittances de loyer ;",
          "la **liste du mat\xE9riel** compris dans la vente ;",
          "les **contrats en cours** : fournisseurs, cr\xE9dit-bail, location de mat\xE9riel, franchise, assurance ;",
          "pour l'**\xE9quipe** : les contrats de travail, l'anciennet\xE9 et les salaires ;",
          "les **autorisations** propres \xE0 votre m\xE9tier (licence, contr\xF4les, dipl\xF4mes exig\xE9s) ;",
          "si vous vendez la soci\xE9t\xE9 : ses statuts et son extrait d'immatriculation."
        ),
        "La liste exacte d\xE9pend de votre situation : votre expert-comptable ou votre notaire la compl\xE9tera. Cochez d\xE8s aujourd'hui ce que vous avez d\xE9j\xE0."
      ),
      en: p(
        "Here is what buyers and their bank most often ask for:",
        ul(
          "the **last three sets of annual accounts** with their income statements;",
          "the **commercial lease** and its amendments, with the latest rent receipts;",
          "the **list of equipment** included in the sale;",
          "**current contracts**: suppliers, leasing, equipment hire, franchise, insurance;",
          "for the **team**: employment contracts, length of service and wages;",
          "the **permits** specific to your trade (licence, inspections, required qualifications);",
          "if you are selling the company: its articles of association and registration extract."
        ),
        "The exact list depends on your situation: your accountant or notaire (French notary) will complete it. Tick off today what you already have."
      )
    },
    keywords: {
      fr: [
        "quels documents",
        "liste des documents",
        "documents a preparer",
        "quels papiers",
        "documents a fournir",
        "documents necessaires",
        "check list",
        "checklist",
        "statuts",
        "kbis",
        "extrait kbis",
        "quittances de loyer",
        "liste du materiel",
        "contrats en cours"
      ],
      en: [
        "which documents",
        "list of documents",
        "documents to prepare",
        "what papers",
        "documents to provide",
        "required documents",
        "check list",
        "checklist",
        "articles of association",
        "kbis",
        "rent receipts",
        "equipment list",
        "current contracts"
      ]
    },
    related: ["bail-commercial", "data-room", "trois-annees"]
  },
  {
    id: "bail-commercial",
    step: 5,
    question: { fr: "Pourquoi le bail est-il si important ?", en: "Why does the lease matter so much?" },
    answer: {
      fr: p(
        "Le **bail commercial**, c'est le contrat qui vous donne le droit d'occuper votre local. Pour le repreneur, c'est la base de tout : sans local, il n'y a plus de commerce. C'est pourquoi il le lit en premier.",
        "Ce qu'il y cherche :",
        ul(
          "la **date de fin** et les conditions de renouvellement : combien de temps est-il tranquille ?",
          "le **loyer** et la fa\xE7on dont il augmente ;",
          "les **activit\xE9s autoris\xE9es** : peut-il faire \xE9voluer le commerce ?",
          "les **clauses sur la vente** : beaucoup de baux pr\xE9voient un accord ou une information du propri\xE9taire, ou des formalit\xE9s \xE0 respecter."
        ),
        "Relisez votre bail d\xE8s maintenant, et faites-le lire par un avocat ou un notaire : un bail mal pr\xE9par\xE9 peut bloquer une vente au dernier moment. Pr\xE9venir votre propri\xE9taire au bon moment fait aussi partie de la pr\xE9paration."
      ),
      en: p(
        "The **French commercial lease** (bail commercial) is the contract that gives you the right to occupy your premises. For the buyer it is the foundation of everything: no premises, no business. That is why they read it first.",
        "What they look for:",
        ul(
          "the **end date** and the renewal terms: how long are they secure?",
          "the **rent** and how it increases;",
          "the **permitted activities**: can they develop the business?",
          "the **clauses about a sale**: many leases require the landlord's agreement or notice, or formalities to follow."
        ),
        "Reread your lease now, and have it read by a lawyer or a notaire (French notary): a poorly prepared lease can block a sale at the last minute. Telling your landlord at the right moment is part of the preparation too."
      )
    },
    keywords: {
      fr: [
        "bail commercial",
        "bail",
        "mon bail",
        "baille",
        "bail 3 6 9",
        "fin de bail",
        "renouvellement du bail",
        "loyer",
        "mon proprietaire",
        "bailleur",
        "accord du proprietaire",
        "cession du bail",
        "clause du bail",
        "le proprietaire peut il refuser",
        "activites autorisees"
      ],
      en: [
        "commercial lease",
        "lease",
        "my lease",
        "end of lease",
        "lease renewal",
        "rent",
        "my landlord",
        "landlord",
        "landlord consent",
        "lease assignment",
        "lease clause",
        "can the landlord refuse",
        "permitted use",
        "tenancy"
      ]
    },
    related: ["fonds-bail-murs", "liste-documents", "facteurs-prix"]
  },
  {
    id: "data-room",
    step: 5,
    question: { fr: "C'est quoi la data room ?", en: "What is the data room?" },
    answer: {
      fr: p(
        "La **data room**, c'est un coffre-fort en ligne pour les documents de votre vente. Sur Globly, elle se trouve dans la fiche de votre annonce.",
        "Son int\xE9r\xEAt : vous y rangez vos bilans, votre bail et vos contrats une seule fois, au lieu de les envoyer par courriel \xE0 chaque repreneur. Et vous savez qui peut les voir.",
        "Elle est **prot\xE9g\xE9e** : seuls les repreneurs qui ont sign\xE9 un engagement de confidentialit\xE9 peuvent l'ouvrir. Les simples visiteurs de votre annonce n'y ont pas acc\xE8s.",
        ul(
          "Donnez \xE0 vos fichiers des noms clairs : \xAB Bilan 2024 \xBB, \xAB Bail commercial \xBB.",
          "V\xE9rifiez que chaque document est complet et lisible.",
          "Retirez ce qui est inutile ou trop personnel."
        )
      ),
      en: p(
        "The **data room** is an online safe for the documents of your sale. On Globly, it sits in your listing's page.",
        "The point: you file your accounts, lease and contracts there once, instead of emailing them to each buyer. And you know who can see them.",
        "It is **protected**: only buyers who have signed a confidentiality agreement can open it. People simply viewing your listing have no access.",
        ul(
          'Give your files clear names: "Accounts 2024", "Commercial lease".',
          "Check that each document is complete and readable.",
          "Remove anything unnecessary or too personal."
        )
      )
    },
    keywords: {
      fr: [
        "data room",
        "dataroom",
        "la data room",
        "c est quoi la data room",
        "coffre fort",
        "coffre fort de documents",
        "deposer mes documents",
        "ou mettre mes documents",
        "envoyer mes bilans",
        "partager mes documents",
        "qui voit mes documents",
        "televerser",
        "espace documents"
      ],
      en: [
        "data room",
        "dataroom",
        "what is the data room",
        "document vault",
        "document safe",
        "upload my documents",
        "where to put my documents",
        "send my accounts",
        "share my documents",
        "who can see my documents",
        "upload",
        "document space"
      ]
    },
    related: ["nda", "liste-documents", "afficher-chiffres"]
  },
  {
    id: "nda",
    step: 5,
    question: { fr: "C'est quoi l'engagement de confidentialit\xE9 ?", en: "What is the confidentiality agreement?" },
    answer: {
      fr: p(
        "L'**engagement de confidentialit\xE9** (les anglophones disent \xAB NDA \xBB), c'est un document par lequel le repreneur s'engage \xE0 garder pour lui ce que vous lui montrez, et \xE0 ne s'en servir que pour \xE9tudier l'achat.",
        "Il vous prot\xE8ge au moment o\xF9 vous livrez vos informations les plus sensibles : vos comptes, votre bail, vos fournisseurs, vos salaires.",
        "Sur Globly, un repreneur doit l'avoir sign\xE9 pour ouvrir votre data room.",
        "Deux pr\xE9cisions honn\xEAtes :",
        ul(
          "il engage le repreneur, mais ne remplace pas votre prudence : montrez les documents au fur et \xE0 mesure que la discussion avance ;",
          "si une information est vraiment strat\xE9gique (une recette, un fichier clients), demandez \xE0 un avocat s'il faut une protection suppl\xE9mentaire."
        )
      ),
      en: p(
        "The **confidentiality agreement** (NDA) is a document in which the buyer undertakes to keep to themselves what you show them, and to use it only to assess the purchase.",
        "It protects you at the moment you hand over your most sensitive information: your accounts, your lease, your suppliers, your wages.",
        "On Globly, a buyer must have signed it to open your data room.",
        "Two honest caveats:",
        ul(
          "it binds the buyer, but does not replace your own caution: show documents step by step as the discussion progresses;",
          "if a piece of information is truly strategic (a recipe, a customer file), ask a lawyer whether extra protection is needed."
        )
      )
    },
    keywords: {
      fr: [
        "nda",
        "engagement de confidentialite",
        "accord de confidentialite",
        "clause de confidentialite",
        "confidentialite",
        "c est quoi un nda",
        "signer un nda",
        "proteger mes informations",
        "non divulgation",
        "il va voler mes idees",
        "copier mon concept",
        "fichier clients"
      ],
      en: [
        "nda",
        "confidentiality agreement",
        "non disclosure agreement",
        "non disclosure",
        "confidentiality",
        "what is an nda",
        "sign an nda",
        "protect my information",
        "steal my ideas",
        "copy my concept",
        "customer file",
        "confidentiality clause"
      ]
    },
    related: ["data-room", "discretion", "premier-echange"]
  },
  // ───────────────────────── Étape 6 — Repreneurs et offres ─────────────────────────
  {
    id: "etape-6",
    step: 6,
    question: { fr: "\xC9tape 6 : r\xE9pondre aux repreneurs et recevoir des offres", en: "Step 6: answer buyers and receive offers" },
    answer: {
      fr: p(
        "Votre annonce est en ligne : des repreneurs vous \xE9crivent par la messagerie de Globly. Votre r\xF4le est de r\xE9pondre, de trier, puis de comparer les offres.",
        ul(
          "**R\xE9pondez vite** et simplement : un repreneur \xE9crit souvent \xE0 plusieurs vendeurs.",
          "**Posez vos questions** : son projet, son exp\xE9rience, son financement.",
          "**Ouvrez vos documents par \xE9tapes**, apr\xE8s l'engagement de confidentialit\xE9.",
          "**Recevez les offres chiffr\xE9es** dans la messagerie : vous pouvez les accepter ou les refuser."
        ),
        "Vous ne payez rien pour recevoir des messages et y r\xE9pondre. Et rien ne vous engage tant que vous n'avez rien sign\xE9 : prenez le temps de comparer."
      ),
      en: p(
        "Your listing is live: buyers write to you through Globly's messaging. Your job is to reply, to sort, then to compare offers.",
        ul(
          "**Reply quickly** and simply: a buyer often writes to several sellers.",
          "**Ask your questions**: their project, their experience, their financing.",
          "**Open your documents in stages**, after the confidentiality agreement.",
          "**Receive priced offers** in the messaging: you can accept or decline them."
        ),
        "You pay nothing to receive messages and reply. And nothing binds you until you have signed something: take the time to compare."
      )
    },
    keywords: {
      fr: [
        "repondre aux repreneurs",
        "etape 6",
        "etape six",
        "recevoir des offres",
        "un repreneur m a ecrit",
        "j ai recu un message",
        "quelqu un est interesse",
        "un acheteur m a contacte",
        "que repondre",
        "comment repondre",
        "acheteur",
        "repreneur",
        "repreneurs"
      ],
      en: [
        "answer buyers",
        "reply to buyers",
        "step 6",
        "step six",
        "receive offers",
        "a buyer wrote to me",
        "i got a message",
        "someone is interested",
        "a buyer contacted me",
        "what should i reply",
        "how to reply",
        "buyer",
        "buyers"
      ]
    },
    related: ["repreneur-serieux", "premier-echange", "lire-offre"]
  },
  {
    id: "repreneur-serieux",
    step: 6,
    question: { fr: "Comment reconna\xEEtre un repreneur s\xE9rieux ?", en: "How do I spot a serious buyer?" },
    answer: {
      fr: p(
        "Un repreneur s\xE9rieux se reconna\xEEt moins \xE0 ses belles paroles qu'\xE0 quelques signes concrets.",
        ul(
          "Il a un **projet clair** : il sait pourquoi votre affaire l'int\xE9resse, et conna\xEEt le m\xE9tier ou s'y pr\xE9pare.",
          "Il parle de son **financement** sans g\xEAne : son apport, ses \xE9changes avec une banque.",
          "Il pose des **questions pr\xE9cises** sur le bail, les chiffres, l'\xE9quipe.",
          "Il accepte de **signer l'engagement de confidentialit\xE9** et de respecter les \xE9tapes.",
          "Son **profil** est renseign\xE9 ; regardez s'il porte une v\xE9rification d'identit\xE9."
        ),
        "\xC0 l'inverse, m\xE9fiez-vous de celui qui presse pour signer vite, refuse de dire comment il paie, ou demande tous vos documents d\xE8s le premier message.",
        "Une question simple fait souvent le tri : \xAB O\xF9 en \xEAtes-vous avec votre banque ? \xBB"
      ),
      en: p(
        "A serious buyer shows less in fine words than in a few concrete signs.",
        ul(
          "They have a **clear project**: they know why your business interests them, and know the trade or are training for it.",
          "They talk about their **financing** openly: their own funds, their talks with a bank.",
          "They ask **precise questions** about the lease, the figures, the team.",
          "They agree to **sign the confidentiality agreement** and follow the steps.",
          "Their **profile** is filled in; check whether it carries identity verification."
        ),
        "Conversely, be wary of anyone who pushes to sign quickly, won't say how they will pay, or asks for all your documents in the first message.",
        'One simple question often sorts them out: "Where are you with your bank?"'
      )
    },
    keywords: {
      fr: [
        "repreneur serieux",
        "acheteur serieux",
        "reconnaitre un repreneur serieux",
        "est il serieux",
        "curieux",
        "touriste",
        "faux acheteur",
        "il me fait perdre mon temps",
        "trier les repreneurs",
        "bon repreneur",
        "repreneur fiable",
        "puis je lui faire confiance",
        "signes de serieux"
      ],
      en: [
        "serious buyer",
        "spot a serious buyer",
        "is he serious",
        "are they serious",
        "time waster",
        "tyre kicker",
        "fake buyer",
        "wasting my time",
        "screen buyers",
        "good buyer",
        "reliable buyer",
        "can i trust them",
        "genuine buyer"
      ]
    },
    related: ["financement-repreneur", "premier-echange", "verification-identite"]
  },
  {
    id: "premier-echange",
    step: 6,
    question: { fr: "Que dire au premier \xE9change ?", en: "What do I say in the first exchange?" },
    answer: {
      fr: p(
        "Le premier \xE9change sert \xE0 faire connaissance, pas \xE0 tout d\xE9voiler.",
        "Ce que vous pouvez **dire** :",
        ul(
          "le m\xE9tier, le secteur g\xE9ographique, l'anciennet\xE9 de l'affaire ;",
          "les grands chiffres d\xE9j\xE0 pr\xE9sents dans l'annonce ;",
          "pourquoi vous vendez et \xE0 quelle \xE9ch\xE9ance."
        ),
        "Ce qu'il vaut mieux **garder pour plus tard**, apr\xE8s l'engagement de confidentialit\xE9 :",
        ul(
          "le nom et l'adresse exacts, si vous tenez \xE0 la discr\xE9tion ;",
          "vos bilans, votre bail, vos contrats ;",
          "les noms de vos salari\xE9s, fournisseurs et gros clients ;",
          "votre prix plancher : celui-l\xE0, ne le donnez jamais."
        ),
        "Et posez vos propres questions : son projet, son exp\xE9rience, son financement. Restez dans la messagerie de Globly tant que vous ne le connaissez pas."
      ),
      en: p(
        "The first exchange is for getting acquainted, not for revealing everything.",
        "What you can **say**:",
        ul(
          "the trade, the area, how long the business has been running;",
          "the headline figures already in the listing;",
          "why you are selling and by when."
        ),
        "What is better **kept for later**, after the confidentiality agreement:",
        ul(
          "the exact name and address, if discretion matters to you;",
          "your accounts, your lease, your contracts;",
          "the names of your employees, suppliers and big customers;",
          "your floor price: never give that one."
        ),
        "And ask your own questions: their project, their experience, their financing. Stay in Globly's messaging until you know them."
      )
    },
    keywords: {
      fr: [
        "premier echange",
        "premier message",
        "premier contact",
        "premier rendez vous",
        "quoi dire",
        "quoi ne pas dire",
        "que dire au repreneur",
        "que repondre au premier message",
        "quelles questions poser au repreneur",
        "premiere visite",
        "faire visiter",
        "visite du commerce",
        "premier appel"
      ],
      en: [
        "first exchange",
        "first message",
        "first contact",
        "first meeting",
        "what to say",
        "what not to say",
        "what to tell the buyer",
        "reply to the first message",
        "questions to ask the buyer",
        "first visit",
        "show them round",
        "viewing",
        "first call"
      ]
    },
    related: ["repreneur-serieux", "nda", "messagerie-offres"]
  },
  {
    id: "financement-repreneur",
    step: 6,
    question: { fr: "Comment le repreneur finance-t-il son achat ?", en: "How does the buyer finance the purchase?" },
    answer: {
      fr: p(
        "Presque toujours avec deux sources :",
        ul(
          "son **apport personnel** : l'argent qu'il met lui-m\xEAme (\xE9conomies, aide familiale, vente d'un bien) ;",
          "un **pr\xEAt bancaire** pour le reste."
        ),
        "La banque demande presque toujours un apport, et elle v\xE9rifie surtout une chose : que l'**EBE** de votre affaire suffit \xE0 rembourser le pr\xEAt tout en laissant de quoi vivre au repreneur. C'est pourquoi vos chiffres et votre prix sont li\xE9s.",
        "Ce que cela change pour vous :",
        ul(
          "demandez t\xF4t quel est son apport et s'il a d\xE9j\xE0 vu une banque ;",
          "un dossier clair de votre c\xF4t\xE9 aide sa banque \xE0 dire oui ;",
          "l'accord de pr\xEAt prend du temps : la vente est g\xE9n\xE9ralement conclue \xAB sous condition \xBB qu'il l'obtienne."
        )
      ),
      en: p(
        "Almost always from two sources:",
        ul(
          "their **own funds**: the money they put in themselves (savings, family help, sale of a property);",
          "a **bank loan** for the rest."
        ),
        "The bank almost always asks for a personal contribution, and it mainly checks one thing: that your business's **EBITDA** is enough to repay the loan while leaving the buyer a living. That is why your figures and your price are linked.",
        "What that means for you:",
        ul(
          "ask early what their own contribution is and whether they have already seen a bank;",
          "a clear file on your side helps their bank say yes;",
          'loan approval takes time: the sale is generally agreed "subject to" them obtaining it.'
        )
      )
    },
    keywords: {
      fr: [
        "financement du repreneur",
        "apport personnel",
        "apport",
        "pret bancaire",
        "la banque du repreneur",
        "il a pas d apport",
        "sans apport",
        "accord de pret",
        "accord de la banque",
        "a t il les moyens",
        "comment il paie",
        "emprunt du repreneur",
        "refus de pret",
        "la banque a refuse"
      ],
      en: [
        "buyer financing",
        "personal contribution",
        "down payment",
        "deposit",
        "bank loan",
        "the buyer s bank",
        "no deposit",
        "loan approval",
        "bank approval",
        "can they afford it",
        "how will they pay",
        "buyer s loan",
        "loan refused",
        "the bank said no"
      ]
    },
    related: ["repreneur-serieux", "credit-vendeur", "lire-offre"]
  },
  {
    id: "lire-offre",
    step: 6,
    question: { fr: "Comment lire une offre ?", en: "How do I read an offer?" },
    answer: {
      fr: p(
        "Une offre, ce n'est pas seulement un chiffre. Avant de r\xE9pondre, regardez cinq choses.",
        ul(
          "**Ce qui est achet\xE9** : le fonds, les parts de la soci\xE9t\xE9, les murs ? Le stock est-il compris ou en plus ?",
          "**Le montant**, et s'il est pay\xE9 en une fois \xE0 la signature ou en partie plus tard.",
          "**Le financement** : apport, pr\xEAt d\xE9j\xE0 accord\xE9 ou encore \xE0 demander.",
          "**Les conditions** : l'offre peut d\xE9pendre de l'accord de la banque, d'un audit, de l'accord du propri\xE9taire.",
          "**Le calendrier** : la date de signature vis\xE9e, et la dur\xE9e pendant laquelle il vous demande de rester \xE0 ses c\xF4t\xE9s."
        ),
        "Sur Globly, l'offre chiffr\xE9e arrive dans la messagerie ; vous l'acceptez ou la refusez. Accepter une offre ouvre la suite de la discussion : la vente elle-m\xEAme se fait par des actes \xE9crits, \xE0 pr\xE9parer avec votre conseil.",
        "N'h\xE9sitez pas \xE0 demander des pr\xE9cisions avant de r\xE9pondre."
      ),
      en: p(
        "An offer is more than a number. Before you answer, look at five things.",
        ul(
          "**What is being bought**: the business, the company's shares, the premises? Is stock included or on top?",
          "**The amount**, and whether it is paid in full at signing or partly later.",
          "**The financing**: own funds, loan already approved or still to be requested.",
          "**The conditions**: the offer may depend on the bank's approval, an audit, the landlord's agreement.",
          "**The timetable**: the target signing date, and how long they ask you to stay alongside them."
        ),
        "On Globly, the priced offer arrives in the messaging; you accept or decline it. Accepting an offer opens the next stage of the discussion: the sale itself is done through written legal documents, prepared with your adviser.",
        "Feel free to ask for details before answering."
      )
    },
    keywords: {
      fr: [
        "lire une offre",
        "j ai recu une offre",
        "jai recu une offre",
        "offre d achat",
        "une offre",
        "offre chiffree",
        "comprendre une offre",
        "que regarder dans une offre",
        "accepter une offre",
        "refuser une offre",
        "offre trop basse",
        "contre proposition",
        "contre offre",
        "repondre a une offre"
      ],
      en: [
        "read an offer",
        "i received an offer",
        "purchase offer",
        "an offer",
        "priced offer",
        "understand an offer",
        "what to look for in an offer",
        "accept an offer",
        "decline an offer",
        "low offer",
        "counter offer",
        "counteroffer",
        "respond to an offer"
      ]
    },
    related: ["plusieurs-offres", "marge-negociation", "lettre-intention"]
  },
  {
    id: "plusieurs-offres",
    step: 6,
    question: { fr: "Plusieurs offres : comment choisir ?", en: "Several offers: how do I choose?" },
    answer: {
      fr: p(
        "C'est une bonne situation, et l'offre la plus haute n'est pas toujours la meilleure. Comparez-les sur quatre points.",
        ul(
          "**La certitude d'aller au bout** : un repreneur qui a son apport et l'accord de sa banque vaut souvent mieux qu'une offre plus \xE9lev\xE9e mais incertaine.",
          "**Les conditions** : moins il y en a, moins il y a de risques que la vente \xE9choue.",
          "**Le paiement** : tout \xE0 la signature, ou une partie plus tard ?",
          "**Le repreneur lui-m\xEAme** : son exp\xE9rience, ce qu'il pr\xE9voit pour vos salari\xE9s et vos clients."
        ),
        "Vous pouvez dire \xE0 chacun, honn\xEAtement, que vous avez d'autres propositions : cela les encourage \xE0 pr\xE9senter leur meilleure offre. N'inventez jamais une offre qui n'existe pas.",
        "Mettez-les c\xF4te \xE0 c\xF4te sur une feuille et montrez-les \xE0 votre expert-comptable avant de vous engager avec l'un d'eux."
      ),
      en: p(
        "It is a good position to be in, and the highest offer is not always the best. Compare them on four points.",
        ul(
          "**Certainty of completing**: a buyer with their own funds and their bank's approval is often worth more than a higher but uncertain offer.",
          "**Conditions**: the fewer there are, the lower the risk that the sale falls through.",
          "**Payment**: all at signing, or part later?",
          "**The buyer themselves**: their experience, what they plan for your staff and customers."
        ),
        "You can tell each of them, honestly, that you have other proposals: it encourages them to put forward their best offer. Never invent an offer that doesn't exist.",
        "Put them side by side on a sheet of paper and show them to your accountant before committing to one."
      )
    },
    keywords: {
      fr: [
        "plusieurs offres",
        "deux offres",
        "comment choisir entre deux offres",
        "comparer les offres",
        "quelle offre choisir",
        "meilleure offre",
        "plusieurs repreneurs",
        "deux repreneurs",
        "faire jouer la concurrence",
        "surenchere",
        "encheres",
        "choisir mon repreneur"
      ],
      en: [
        "several offers",
        "two offers",
        "multiple offers",
        "how to choose between offers",
        "compare offers",
        "which offer to choose",
        "best offer",
        "several buyers",
        "two buyers",
        "bidding war",
        "competing offers",
        "choose my buyer"
      ]
    },
    related: ["lire-offre", "financement-repreneur", "lettre-intention"]
  },
  {
    id: "credit-vendeur",
    step: 6,
    question: { fr: "C'est quoi le cr\xE9dit-vendeur ?", en: "What is seller financing?" },
    answer: {
      fr: p(
        "Le **cr\xE9dit-vendeur**, c'est quand vous acceptez d'\xEAtre pay\xE9 d'une partie du prix **plus tard**, par versements, au lieu de tout recevoir le jour de la vente. En clair, vous pr\xEAtez une partie du prix au repreneur.",
        "Exemple : sur un prix de 200 000 \u20AC, il vous verse 170 000 \u20AC \xE0 la signature et les 30 000 \u20AC restants par mensualit\xE9s.",
        "Pourquoi un repreneur le demande : pour compl\xE9ter son financement. Cela peut d\xE9bloquer une vente, et montrer que vous croyez en votre affaire.",
        "Le **risque** est r\xE9el : si l'affaire marche moins bien apr\xE8s votre d\xE9part, il peut ne plus vous payer. C'est une d\xE9cision \xE0 ne jamais prendre seul :",
        ul(
          "n'acceptez que pour une part que vous pourriez supporter de perdre ;",
          "demandez \xE0 votre avocat ou notaire quelles garanties pr\xE9voir, et faites tout \xE9crire dans l'acte."
        )
      ),
      en: p(
        "**Seller financing** (cr\xE9dit-vendeur) is when you agree to be paid part of the price **later**, in instalments, instead of receiving it all on the day of the sale. In plain terms, you lend the buyer part of the price.",
        "Example: on a price of \u20AC200,000, they pay you \u20AC170,000 at signing and the remaining \u20AC30,000 in monthly instalments.",
        "Why a buyer asks for it: to top up their financing. It can unlock a sale, and shows you believe in your business.",
        "The **risk** is real: if the business does less well after you leave, they may stop paying you. It is a decision never to take alone:",
        ul(
          "only agree to a share you could bear to lose;",
          "ask your lawyer or notaire (French notary) which guarantees to provide for, and have everything written into the deed."
        )
      )
    },
    keywords: {
      fr: [
        "credit vendeur",
        "credit vendeur c est quoi",
        "payer en plusieurs fois",
        "paiement en plusieurs fois",
        "paiement echelonne",
        "payer plus tard",
        "il veut payer plus tard",
        "mensualites",
        "paiement differe",
        "pret vendeur",
        "etaler le paiement",
        "et s il ne paie pas",
        "facilites de paiement"
      ],
      en: [
        "seller financing",
        "vendor financing",
        "vendor loan",
        "seller credit",
        "pay in instalments",
        "pay in installments",
        "deferred payment",
        "pay later",
        "they want to pay later",
        "monthly payments",
        "spread the payment",
        "what if they do not pay",
        "staged payment"
      ]
    },
    related: ["financement-repreneur", "lire-offre", "redaction-actes-cout"]
  },
  // ───────────────────────── Étape 7 — Négocier et signer ─────────────────────────
  {
    id: "etape-7",
    step: 7,
    question: { fr: "\xC9tape 7 : n\xE9gocier, lettre d'intention et signature", en: "Step 7: negotiate, letter of intent and signing" },
    answer: {
      fr: p(
        "Vous avez un repreneur s\xE9rieux : il reste \xE0 transformer un accord de principe en vente sign\xE9e. Cela se fait par \xE9crit, en plusieurs temps, et avec des professionnels.",
        ul(
          "**N\xE9gocier** le prix et les conditions, en gardant votre prix plancher en t\xEAte.",
          "**La lettre d'intention** : le repreneur \xE9crit ce qu'il propose, souvent avec une p\xE9riode d'exclusivit\xE9.",
          "**L'audit** : il v\xE9rifie vos comptes, votre bail et vos contrats.",
          "**Le compromis**, puis **l'acte de cession** : la vente devient d\xE9finitive et vous \xEAtes pay\xE9."
        ),
        "\xC0 cette \xE9tape, ne signez rien sans l'avoir fait relire par votre avocat, votre notaire ou votre expert-comptable. C'est le moment o\xF9 leur aide compte le plus."
      ),
      en: p(
        "You have a serious buyer: what remains is turning an agreement in principle into a signed sale. This is done in writing, in several stages, and with professionals.",
        ul(
          "**Negotiate** price and terms, keeping your floor price in mind.",
          "**The letter of intent**: the buyer writes down what they propose, often with an exclusivity period.",
          "**The audit**: they check your accounts, your lease and your contracts.",
          "**The preliminary agreement**, then the **deed of sale**: the sale becomes final and you are paid."
        ),
        "At this stage, sign nothing without having it read by your lawyer, your notaire (French notary) or your accountant. This is when their help counts the most."
      )
    },
    keywords: {
      fr: [
        "negocier",
        "etape 7",
        "etape sept",
        "negociation",
        "derniere etape",
        "conclure la vente",
        "finaliser la vente",
        "signature",
        "signer la vente",
        "comment se passe la signature",
        "on est d accord sur le prix",
        "accord de principe",
        "la suite apres l offre"
      ],
      en: [
        "negotiate",
        "step 7",
        "step seven",
        "negotiation",
        "last step",
        "close the sale",
        "finalise the sale",
        "finalize the sale",
        "signing",
        "sign the sale",
        "how does signing work",
        "we agreed on the price",
        "agreement in principle"
      ]
    },
    related: ["lettre-intention", "audit-repreneur", "compromis-acte"]
  },
  {
    id: "lettre-intention",
    step: 7,
    question: { fr: "C'est quoi la lettre d'intention ?", en: "What is the letter of intent?" },
    answer: {
      fr: p(
        "La **lettre d'intention** (on dit aussi \xAB LOI \xBB, de l'anglais \xAB letter of intent \xBB) est un document dans lequel le repreneur \xE9crit noir sur blanc ce qu'il propose : ce qu'il ach\xE8te, \xE0 quel prix, \xE0 quelles conditions et selon quel calendrier.",
        "Elle n'est en g\xE9n\xE9ral pas encore la vente : elle fixe le cadre de la suite. Mais selon la fa\xE7on dont elle est r\xE9dig\xE9e, certaines de ses clauses peuvent vous engager r\xE9ellement.",
        "C'est le cas de l'**exclusivit\xE9** : pendant une p\xE9riode donn\xE9e, vous vous engagez \xE0 ne plus discuter avec d'autres repreneurs. C'est normal qu'il la demande, puisqu'il va d\xE9penser du temps et de l'argent en v\xE9rifications. Veillez \xE0 ce qu'elle soit limit\xE9e dans le temps.",
        "Faites relire la lettre par un avocat **avant** de la signer : c'est elle qui sert ensuite de base \xE0 toute la n\xE9gociation."
      ),
      en: p(
        "The **letter of intent** (LOI) is a document in which the buyer sets out in black and white what they propose: what they are buying, at what price, on what terms and to what timetable.",
        "It is generally not yet the sale: it frames what comes next. But depending on how it is worded, some of its clauses can genuinely bind you.",
        "That is the case with **exclusivity**: for a set period, you undertake to stop talking to other buyers. It is normal for them to ask, since they are about to spend time and money on checks. Make sure it is limited in time.",
        "Have the letter read by a lawyer **before** signing it: it then serves as the basis for the whole negotiation."
      )
    },
    keywords: {
      fr: [
        "lettre d intention",
        "lettre dintention",
        "loi",
        "c est quoi une loi",
        "exclusivite",
        "clause d exclusivite",
        "periode d exclusivite",
        "il demande l exclusivite",
        "offre ecrite",
        "protocole d accord",
        "lettre d offre",
        "est ce que ca m engage",
        "engagement ecrit"
      ],
      en: [
        "letter of intent",
        "loi",
        "what is an loi",
        "exclusivity",
        "exclusivity clause",
        "exclusivity period",
        "they want exclusivity",
        "written offer",
        "heads of terms",
        "term sheet",
        "offer letter",
        "is it binding",
        "memorandum of understanding"
      ]
    },
    related: ["audit-repreneur", "compromis-acte", "plusieurs-offres"]
  },
  {
    id: "audit-repreneur",
    step: 7,
    question: { fr: "C'est quoi l'audit du repreneur ?", en: "What is the buyer's audit?" },
    answer: {
      fr: p(
        "Avant de s'engager pour de bon, le repreneur v\xE9rifie que ce que vous lui avez dit est exact. On appelle cela l'**audit**, ou \xAB due diligence \xBB en anglais. Ce n'est pas un signe de m\xE9fiance : sa banque l'exige souvent.",
        "Ce qu'il regarde, souvent avec son propre expert-comptable ou avocat :",
        ul(
          "vos **comptes** : les chiffres annonc\xE9s correspondent-ils aux bilans ?",
          "votre **bail** et vos **contrats** ;",
          "votre **\xE9quipe** : contrats, salaires, litiges \xE9ventuels ;",
          "votre **mat\xE9riel** et vos autorisations ;",
          "vos **dettes** et litiges en cours, surtout si vous vendez la soci\xE9t\xE9."
        ),
        "Comment bien le vivre : un dossier complet dans la data room, des r\xE9ponses rapides, et de la franchise. Un d\xE9faut annonc\xE9 d'avance se n\xE9gocie ; un d\xE9faut d\xE9couvert pendant l'audit fait douter de tout le reste."
      ),
      en: p(
        "Before committing for good, the buyer checks that what you told them is accurate. This is the **audit**, or due diligence. It is not a sign of mistrust: their bank often requires it.",
        "What they look at, often with their own accountant or lawyer:",
        ul(
          "your **accounts**: do the stated figures match the annual accounts?",
          "your **lease** and your **contracts**;",
          "your **team**: contracts, wages, any disputes;",
          "your **equipment** and permits;",
          "your **debts** and ongoing disputes, especially if you are selling the company."
        ),
        "How to get through it well: a complete file in the data room, quick answers, and frankness. A flaw disclosed in advance can be negotiated; a flaw discovered during the audit casts doubt on everything else."
      )
    },
    keywords: {
      fr: [
        "audit",
        "audit du repreneur",
        "due diligence",
        "due dil",
        "verifications du repreneur",
        "il verifie mes comptes",
        "il veut tout verifier",
        "controle des comptes",
        "audit d acquisition",
        "il pose trop de questions",
        "verification des chiffres",
        "son comptable veut voir"
      ],
      en: [
        "audit",
        "buyer s audit",
        "due diligence",
        "due dil",
        "buyer checks",
        "checking my accounts",
        "they want to check everything",
        "review of the accounts",
        "acquisition audit",
        "too many questions",
        "verification of figures",
        "their accountant wants to see"
      ]
    },
    related: ["data-room", "garantie-actif-passif", "compromis-acte"]
  },
  {
    id: "garantie-actif-passif",
    step: 7,
    question: { fr: "C'est quoi la garantie d'actif et de passif ?", en: "What is the warranty on assets and liabilities?" },
    answer: {
      fr: p(
        "La **garantie d'actif et de passif** (on entend aussi \xAB GAP \xBB) concerne surtout la vente des **parts d'une soci\xE9t\xE9**. Le repreneur reprend alors la soci\xE9t\xE9 avec tout son pass\xE9, y compris ce qu'il ne peut pas voir.",
        "Par cette garantie, vous vous engagez \xE0 le d\xE9dommager si une mauvaise surprise appara\xEEt apr\xE8s la vente alors que son origine est ant\xE9rieure : une dette oubli\xE9e, un redressement, un litige avec un ancien salari\xE9.",
        "Exemple : six mois apr\xE8s la vente, un contr\xF4le r\xE9clame une somme pour une ann\xE9e o\xF9 vous dirigiez encore. La garantie pr\xE9voit qui paie.",
        "Tout s'y n\xE9gocie : sa dur\xE9e, son plafond, le montant en dessous duquel on ne r\xE9clame rien, et parfois une partie du prix mise de c\xF4t\xE9 pour la couvrir.",
        "C'est un document qui peut vous engager longtemps apr\xE8s la vente : faites-le r\xE9diger ou relire par un avocat, sans exception."
      ),
      en: p(
        `The **warranty on assets and liabilities** (garantie d'actif et de passif, or "GAP") mainly concerns the sale of a **company's shares**. The buyer then takes the company with its whole past, including what they cannot see.`,
        "Through this warranty you undertake to compensate them if a bad surprise appears after the sale although its cause predates it: a forgotten debt, a reassessment, a dispute with a former employee.",
        "Example: six months after the sale, an inspection claims a sum for a year when you were still in charge. The warranty settles who pays.",
        "Everything in it is negotiated: its duration, its cap, the amount below which nothing is claimed, and sometimes part of the price set aside to cover it.",
        "It is a document that can bind you long after the sale: have it drafted or reviewed by a lawyer, without exception."
      )
    },
    keywords: {
      fr: [
        "garantie d actif et de passif",
        "garantie de passif",
        "garantie d actif",
        "gap",
        "c est quoi la gap",
        "garantie apres la vente",
        "dette cachee",
        "dette oubliee",
        "redressement apres la vente",
        "je suis responsable apres la vente",
        "plafond de garantie",
        "sequestre de garantie"
      ],
      en: [
        "warranty on assets and liabilities",
        "liability warranty",
        "representations and warranties",
        "gap",
        "what is the gap",
        "warranty after the sale",
        "hidden debt",
        "forgotten debt",
        "liable after the sale",
        "warranty cap",
        "indemnity",
        "seller warranties"
      ]
    },
    related: ["fonds-ou-parts", "audit-repreneur", "redaction-actes-cout"]
  },
  {
    id: "compromis-acte",
    step: 7,
    question: { fr: "Compromis et acte de cession : comment \xE7a se passe ?", en: "Preliminary agreement and deed of sale: how does it work?" },
    answer: {
      fr: p(
        "La vente se signe le plus souvent en deux temps.",
        ul(
          "**Le compromis** (ou promesse de vente) : vous et le repreneur vous engagez sur le prix et les conditions. Il contient des \xAB conditions suspensives \xBB : des \xE9v\xE9nements qui doivent se r\xE9aliser pour que la vente ait lieu, par exemple l'obtention du pr\xEAt du repreneur.",
          "**L'acte de cession** : la signature d\xE9finitive, une fois les conditions r\xE9alis\xE9es. Le repreneur paie, vous remettez les cl\xE9s, et l'inventaire du stock est fait."
        ),
        "Entre les deux, il s'\xE9coule du temps : celui du pr\xEAt, des v\xE9rifications et des formalit\xE9s.",
        "\xC0 savoir pour votre tr\xE9sorerie : apr\xE8s la vente d'un fonds de commerce, le prix peut rester bloqu\xE9 quelque temps chez un professionnel, le temps des formalit\xE9s et pour permettre \xE0 vos cr\xE9anciers \xE9ventuels de se manifester. Demandez \xE0 votre avocat ou notaire quand vous disposerez r\xE9ellement de l'argent."
      ),
      en: p(
        "The sale is most often signed in two stages.",
        ul(
          '**The preliminary agreement** (compromis, or promise to sell): you and the buyer commit to the price and terms. It contains "conditions precedent": events that must happen for the sale to go ahead, for example the buyer obtaining their loan.',
          "**The deed of sale** (acte de cession): the final signature, once the conditions are met. The buyer pays, you hand over the keys, and the stock inventory is taken."
        ),
        "Between the two, time passes: for the loan, the checks and the formalities.",
        "Worth knowing for your cash flow: after the sale of a French business (fonds de commerce), the price may be held for a while by a professional, during the formalities and to let any creditors of yours come forward. Ask your lawyer or notaire (French notary) when you will actually have the money."
      )
    },
    keywords: {
      fr: [
        "compromis",
        "compromis de vente",
        "promesse de vente",
        "acte de cession",
        "acte de vente",
        "acte definitif",
        "conditions suspensives",
        "condition suspensive",
        "signature definitive",
        "quand suis je paye",
        "quand je touche l argent",
        "prix bloque",
        "sequestre",
        "remise des cles"
      ],
      en: [
        "preliminary agreement",
        "compromis",
        "promise to sell",
        "deed of sale",
        "sale agreement",
        "final deed",
        "conditions precedent",
        "subject to finance",
        "final signature",
        "when do i get paid",
        "when do i get the money",
        "price held",
        "escrow",
        "handing over the keys",
        "completion"
      ]
    },
    related: ["lettre-intention", "redaction-actes-cout", "stock"]
  },
  {
    id: "redaction-actes-cout",
    step: 7,
    question: { fr: "Qui r\xE9dige les actes, et combien \xE7a co\xFBte ?", en: "Who drafts the legal documents, and what does it cost?" },
    answer: {
      fr: p(
        "Les actes de la vente sont r\xE9dig\xE9s par un **avocat** ou un **notaire**. Si la vente comprend les murs, le notaire est incontournable pour la partie immobili\xE8re. Votre expert-comptable, lui, pr\xE9pare les chiffres et vous \xE9claire sur la fiscalit\xE9.",
        "Souvent, le repreneur a son propre conseil et vous le v\xF4tre : chacun d\xE9fend les int\xE9r\xEAts de son client. Avoir le v\xF4tre n'est pas un luxe.",
        "Pour le co\xFBt, il n'existe pas de tarif unique :",
        ul(
          "les **honoraires** d\xE9pendent du professionnel et de la complexit\xE9 du dossier : demandez un devis \xE9crit avant de commencer ;",
          "la vente donne aussi lieu \xE0 des **droits et frais de formalit\xE9s**, en g\xE9n\xE9ral \xE0 la charge du repreneur ;",
          "ce qui est pay\xE9 par qui se n\xE9gocie et s'\xE9crit dans l'acte."
        ),
        "Demandez deux devis et comparez ce qui est compris dans chacun."
      ),
      en: p(
        "The legal documents of the sale are drafted by a **lawyer** or a **notaire** (French notary). If the sale includes the premises, the notaire is unavoidable for the property part. Your accountant prepares the figures and advises you on tax.",
        "Often the buyer has their own adviser and you have yours: each defends their client's interests. Having your own is not a luxury.",
        "As for cost, there is no single rate:",
        ul(
          "**fees** depend on the professional and on how complex the file is: ask for a written quote before starting;",
          "the sale also gives rise to **duties and formality costs**, generally borne by the buyer;",
          "who pays what is negotiated and written into the deed."
        ),
        "Ask for two quotes and compare what each one includes."
      )
    },
    keywords: {
      fr: [
        "qui redige les actes",
        "redaction des actes",
        "avocat",
        "notaire",
        "avocat ou notaire",
        "honoraires",
        "frais d avocat",
        "frais de notaire",
        "combien coute un avocat",
        "combien coute la vente",
        "devis",
        "frais de cession",
        "qui paie les frais",
        "frais d acte"
      ],
      en: [
        "who drafts the documents",
        "drafting the deeds",
        "lawyer",
        "notary",
        "notaire",
        "solicitor",
        "legal fees",
        "lawyer fees",
        "notary fees",
        "how much does a lawyer cost",
        "cost of the sale",
        "quote",
        "who pays the fees",
        "legal costs"
      ]
    },
    related: ["besoin-intermediaire", "compromis-acte", "fiscalite-vente"]
  },
  {
    id: "accompagnement-repreneur",
    step: 7,
    question: { fr: "Dois-je rester apr\xE8s la vente ?", en: "Do I have to stay on after the sale?" },
    answer: {
      fr: p(
        "Tr\xE8s souvent, oui, pendant un temps : c'est ce qu'on appelle la **p\xE9riode d'accompagnement**. Vous restez aux c\xF4t\xE9s du repreneur pour lui passer le relais.",
        "Concr\xE8tement, vous lui pr\xE9sentez vos clients et vos fournisseurs, vous lui montrez vos fa\xE7ons de faire, le mat\xE9riel, les habitudes de la maison. Pour lui, c'est ce qui s\xE9curise son achat ; pour vous, c'est un argument qui soutient votre prix.",
        "Tout doit \xEAtre **\xE9crit dans l'acte** :",
        ul(
          "la dur\xE9e et votre pr\xE9sence (tous les jours, quelques heures par semaine) ;",
          "si cet accompagnement est pay\xE9 ou compris dans le prix ;",
          "sous quelle forme vous intervenez."
        ),
        "L'acte contient aussi tr\xE8s souvent un **engagement de non-concurrence** : vous vous engagez \xE0 ne pas rouvrir la m\xEAme activit\xE9 \xE0 proximit\xE9. Faites pr\xE9ciser sa port\xE9e par votre avocat, surtout si vous comptez continuer \xE0 travailler."
      ),
      en: p(
        "Very often, yes, for a while: this is called the **handover period**. You stay alongside the buyer to pass things on.",
        "In practice, you introduce them to your customers and suppliers, show them how you work, the equipment, the habits of the house. For them, it secures the purchase; for you, it is an argument that supports your price.",
        "Everything must be **written into the deed**:",
        ul(
          "the duration and your presence (every day, a few hours a week);",
          "whether this handover is paid or included in the price;",
          "in what capacity you take part."
        ),
        "The deed also very often contains a **non-compete undertaking**: you agree not to reopen the same activity nearby. Have your lawyer spell out its scope, especially if you intend to keep working."
      )
    },
    keywords: {
      fr: [
        "rester apres la vente",
        "accompagnement du repreneur",
        "periode d accompagnement",
        "passer le relais",
        "passation",
        "transition",
        "former le repreneur",
        "presenter mes clients",
        "non concurrence",
        "clause de non concurrence",
        "puis je rouvrir un commerce",
        "travailler apres la vente",
        "tuilage"
      ],
      en: [
        "stay on after the sale",
        "handover period",
        "handover",
        "transition period",
        "pass things on",
        "train the buyer",
        "introduce my customers",
        "non compete",
        "non compete clause",
        "can i open another shop",
        "work after the sale",
        "stay after selling"
      ]
    },
    related: ["dependance-dirigeant", "compromis-acte", "depart-retraite"]
  },
  {
    id: "fiscalite-vente",
    step: 7,
    question: { fr: "Vais-je payer des imp\xF4ts sur la vente ?", en: "Will I pay tax on the sale?" },
    answer: {
      fr: p(
        "En g\xE9n\xE9ral, oui : le prix de vente n'est pas ce qu'il vous reste en poche. Mieux vaut le savoir avant de fixer votre prix.",
        "Le principe : le fisc s'int\xE9resse \xE0 la **plus-value**, c'est-\xE0-dire, en simplifiant, la diff\xE9rence entre ce que vous vendez et ce que l'affaire vous avait co\xFBt\xE9. C'est ce gain qui est impos\xE9, pas le prix entier.",
        "Le montant d\xE9pend de nombreux \xE9l\xE9ments : ce que vous vendez (le fonds ou les parts), la forme de votre entreprise, depuis combien de temps vous la d\xE9tenez, sa taille, votre situation personnelle. Des **all\xE8gements** existent dans certains cas, par exemple pour les petites entreprises ou en cas de d\xE9part \xE0 la retraite.",
        "Je ne vous donnerai aucun chiffre : ces r\xE8gles changent, et une erreur co\xFBterait cher. Demandez \xE0 votre expert-comptable une **simulation de ce qu'il vous restera net**, avant de signer quoi que ce soit."
      ),
      en: p(
        "Generally, yes: the sale price is not what ends up in your pocket. Better to know before you set your price.",
        "The principle: the French tax authorities look at the **capital gain**, meaning, put simply, the difference between what you sell for and what the business cost you. It is that gain that is charged, not the whole price.",
        "The amount depends on many things: what you sell (the business or the shares), your company's legal form, how long you have owned it, its size, your personal situation. **Reliefs** exist in certain cases, for example for small businesses or on retirement.",
        "I won't give you any figure: these rules change, and a mistake would be costly. Ask your accountant for a **simulation of what you will have left net**, before signing anything."
      )
    },
    keywords: {
      fr: [
        "impots sur la vente",
        "impot",
        "impots",
        "fiscalite",
        "fiscalite de la vente",
        "plus value",
        "plus values",
        "taxe",
        "taxes",
        "combien d impots",
        "exoneration",
        "abattement",
        "ce qu il me reste net",
        "net vendeur",
        "net d impot",
        "le fisc"
      ],
      en: [
        "tax on the sale",
        "tax",
        "taxes",
        "taxation",
        "capital gain",
        "capital gains",
        "capital gains tax",
        "how much tax",
        "exemption",
        "tax relief",
        "what will i have left",
        "net proceeds",
        "after tax",
        "tax authorities"
      ]
    },
    related: ["depart-retraite", "fonds-ou-parts", "besoin-intermediaire"]
  },
  {
    id: "depart-retraite",
    step: 7,
    question: { fr: "Je vends pour partir \xE0 la retraite", en: "I'm selling to retire" },
    answer: {
      fr: p(
        "C'est la raison la plus fr\xE9quente, et les repreneurs la comprennent tout de suite : elle rassure.",
        "Trois points m\xE9ritent d'\xEAtre pr\xE9par\xE9s t\xF4t :",
        ul(
          "**La fiscalit\xE9** : des r\xE8gles fiscales particuli\xE8res existent en cas de d\xE9part \xE0 la retraite. Elles sont soumises \xE0 des conditions, et le calendrier entre la vente et le d\xE9part peut compter. Votre expert-comptable vous dira si vous y avez droit.",
          "**Votre retraite elle-m\xEAme** : faites le point avec votre caisse de retraite sur vos droits et sur la date possible, pour caler celle de la vente.",
          "**Le passage de relais** : vous resterez sans doute quelque temps aux c\xF4t\xE9s du repreneur. Demandez comment cela s'articule avec votre retraite."
        ),
        "Le bon r\xE9flexe : prendre rendez-vous avec votre expert-comptable **avant** de publier l'annonce, en lui disant la date de d\xE9part que vous visez."
      ),
      en: p(
        "It is the most common reason, and buyers understand it straight away: it is reassuring.",
        "Three points are worth preparing early:",
        ul(
          "**Tax**: special French tax rules exist for owners who retire. They come with conditions, and the timing between the sale and your retirement can matter. Your accountant will tell you whether you qualify.",
          "**Your pension itself**: review your entitlements and possible date with your pension fund, so you can set the date of the sale.",
          "**The handover**: you will probably stay alongside the buyer for a while. Ask how that fits with your retirement."
        ),
        "The right move: book a meeting with your accountant **before** publishing the listing, telling them the retirement date you are aiming for."
      )
    },
    keywords: {
      fr: [
        "depart a la retraite",
        "partir a la retraite",
        "je pars a la retraite",
        "depart en retraite",
        "je prends ma retraite",
        "bientot a la retraite",
        "caisse de retraite",
        "ma pension",
        "arreter de travailler",
        "fin de carriere",
        "vendre avant la retraite",
        "retraite"
      ],
      en: [
        "retirement",
        "retire",
        "retiring",
        "i am retiring",
        "selling to retire",
        "about to retire",
        "pension",
        "pension fund",
        "my pension",
        "stop working",
        "end of career",
        "sell before retirement"
      ]
    },
    related: ["fiscalite-vente", "quand-commencer", "accompagnement-repreneur"]
  },
  // ───────────────────────── Globly ─────────────────────────
  {
    id: "formules-globly",
    step: 0,
    question: { fr: "Quelles sont les formules et leurs prix ?", en: "What are the plans and their prices?" },
    answer: {
      fr: p(
        "Globly propose trois formules.",
        ul(
          "**Gratuite** : une annonce active. Publier est gratuit, et vous ne payez rien pour recevoir des messages et y r\xE9pondre.",
          "**Pro**, 29 \u20AC par mois : 5 annonces actives, 20 nouveaux contacts par mois, annonces et analyses compl\xE8tes.",
          "**Business**, 59 \u20AC par mois : illimit\xE9, avec la prospection cibl\xE9e."
        ),
        "S'y ajoutent deux achats \xE0 l'unit\xE9 :",
        ul(
          "la **mise en avant** d'une annonce : 10 \u20AC pour 30 jours ;",
          "pour un repreneur en formule gratuite, le **d\xE9blocage d'une annonce** : 5 \u20AC."
        ),
        "Globi, l'assistant, r\xE9pond \xE0 25 questions par jour en formule gratuite, 60 en Pro et 120 en Business (8 pour un visiteur sans compte).",
        "Les abonnements se g\xE8rent et se r\xE9silient depuis la page **Formules**. Pour vendre un seul commerce, la formule gratuite permet de d\xE9marrer."
      ),
      en: p(
        "Globly offers three plans.",
        ul(
          "**Free**: one active listing. Publishing is free, and you pay nothing to receive messages and reply.",
          "**Pro**, \u20AC29 a month: 5 active listings, 20 new contacts a month, full listings and analyses.",
          "**Business**, \u20AC59 a month: unlimited, with targeted prospecting."
        ),
        "Two one-off purchases come on top:",
        ul(
          "**featuring** a listing: \u20AC10 for 30 days;",
          "for a buyer on the free plan, **unlocking a listing**: \u20AC5."
        ),
        "Globi, the assistant, answers 25 questions a day on the free plan, 60 on Pro and 120 on Business (8 for a visitor without an account).",
        "Subscriptions are managed and cancelled from the **Plans** page. To sell a single business, the free plan lets you get started."
      )
    },
    keywords: {
      fr: [
        "formules",
        "les formules",
        "tarifs",
        "tarif",
        "abonnement",
        "abonnements",
        "formule pro",
        "formule business",
        "prix des formules",
        "resilier",
        "resilier mon abonnement",
        "annuler mon abonnement",
        "offre pro",
        "70 euros",
        "120 euros",
        "page formules"
      ],
      en: [
        "plans",
        "pricing",
        "prices of the plans",
        "subscription",
        "subscriptions",
        "pro plan",
        "business plan",
        "cancel",
        "cancel my subscription",
        "unsubscribe",
        "upgrade",
        "plans page",
        "monthly fee",
        "membership"
      ]
    },
    related: ["gratuit-globly", "mise-en-avant", "contacter-equipe"]
  },
  {
    id: "contact-repreneur-globly",
    step: 0,
    question: { fr: "Comment un repreneur me contacte-t-il ?", en: "How does a buyer contact me?" },
    answer: {
      fr: p(
        "Les repreneurs d\xE9couvrent votre annonce sur la **marketplace** ou sur la **carte 3D** de Globly. Celui qui est int\xE9ress\xE9 vous \xE9crit par la **messagerie** du site.",
        "De votre c\xF4t\xE9 :",
        ul(
          "vous n'avez rien \xE0 payer pour recevoir ses messages ni pour y r\xE9pondre ;",
          "vous retrouvez vos \xE9changes dans la messagerie, et votre annonce dans votre tableau de bord ;",
          "votre num\xE9ro SIRET reste masqu\xE9 si vous l'avez choisi."
        ),
        "Bon \xE0 savoir : un repreneur en formule gratuite peut d\xE9bloquer une annonce pour 5 \u20AC. Celui qui a fait cette d\xE9marche pour la v\xF4tre montre d\xE9j\xE0 un int\xE9r\xEAt r\xE9el.",
        "Pensez \xE0 passer r\xE9guli\xE8rement sur le site pour ne pas laisser un message sans r\xE9ponse."
      ),
      en: p(
        "Buyers discover your listing on Globly's **marketplace** or **3D map**. An interested buyer writes to you through the site's **messaging**.",
        "On your side:",
        ul(
          "you pay nothing to receive their messages or to reply;",
          "you find your conversations in the messaging, and your listing in your dashboard;",
          "your SIRET number (French business ID) stays hidden if you chose that."
        ),
        "Good to know: a buyer on the free plan can unlock a listing for \u20AC5. One who has done that for yours is already showing real interest.",
        "Remember to visit the site regularly so no message goes unanswered."
      )
    },
    keywords: {
      fr: [
        "comment un repreneur me contacte",
        "comment on me contacte",
        "etre contacte",
        "comment les repreneurs me trouvent",
        "ou voir mon annonce",
        "carte 3d",
        "la carte",
        "marketplace",
        "debloquer une annonce",
        "5 euros",
        "qui voit mon annonce",
        "recevoir des contacts",
        "prise de contact"
      ],
      en: [
        "how does a buyer contact me",
        "how will i be contacted",
        "get contacted",
        "how do buyers find me",
        "where is my listing shown",
        "3d map",
        "the map",
        "marketplace",
        "unlock a listing",
        "5 euros",
        "who sees my listing",
        "receive enquiries",
        "get in touch with me"
      ]
    },
    related: ["messagerie-offres", "premier-echange", "annonce-active"]
  },
  {
    id: "messagerie-offres",
    step: 0,
    question: { fr: "Comment marchent la messagerie et les offres ?", en: "How do messaging and offers work?" },
    answer: {
      fr: p(
        "La **messagerie** de Globly est l'endroit o\xF9 vous discutez avec les repreneurs, sans avoir \xE0 donner tout de suite votre t\xE9l\xE9phone ou votre adresse \xE9lectronique.",
        "Elle sert aussi aux **offres chiffr\xE9es** : un repreneur peut vous y adresser une proposition avec un montant. Vous avez alors deux r\xE9ponses possibles : **accepter** ou **refuser**.",
        ul(
          "Rien ne vous oblige \xE0 r\xE9pondre dans la minute : relisez ce que l'offre couvre vraiment.",
          "Si elle est trop basse, refusez-la et expliquez pourquoi par message : le repreneur peut en pr\xE9senter une autre.",
          "Accepter une offre marque votre accord sur un montant ; la vente elle-m\xEAme passe ensuite par des actes \xE9crits, avec vos conseils."
        ),
        "Garder vos \xE9changes dans la messagerie vous laisse une trace \xE9crite de tout ce qui a \xE9t\xE9 dit."
      ),
      en: p(
        "Globly's **messaging** is where you talk with buyers, without having to give out your phone number or email straight away.",
        "It is also used for **priced offers**: a buyer can send you a proposal with an amount there. You then have two possible answers: **accept** or **decline**.",
        ul(
          "Nothing forces you to answer within the minute: reread what the offer really covers.",
          "If it is too low, decline it and explain why in a message: the buyer can put forward another.",
          "Accepting an offer marks your agreement on an amount; the sale itself then goes through written legal documents, with your advisers."
        ),
        "Keeping your exchanges in the messaging leaves you a written record of everything that was said."
      )
    },
    keywords: {
      fr: [
        "messagerie",
        "la messagerie",
        "mes messages",
        "envoyer un message",
        "ou sont mes messages",
        "comment marche la messagerie",
        "chat",
        "discussion",
        "conversation",
        "bouton accepter",
        "bouton refuser",
        "faire une offre",
        "offre dans la messagerie"
      ],
      en: [
        "messaging",
        "messages",
        "my messages",
        "send a message",
        "where are my messages",
        "how does messaging work",
        "chat",
        "conversation",
        "inbox",
        "accept button",
        "decline button",
        "make an offer",
        "offer in the messaging"
      ]
    },
    related: ["lire-offre", "premier-echange", "contact-repreneur-globly"]
  },
  {
    id: "verification-identite",
    step: 0,
    question: { fr: "\xC0 quoi sert la v\xE9rification d'identit\xE9 ?", en: "What is identity verification for?" },
    answer: {
      fr: p(
        "Sur Globly, les **profils** peuvent porter une **v\xE9rification d'identit\xE9**. Elle indique que la personne a justifi\xE9 qui elle est.",
        "Pour vous, vendeur, c'est un rep\xE8re utile :",
        ul(
          "avant de r\xE9pondre \xE0 un repreneur, ouvrez son profil et regardez s'il est v\xE9rifi\xE9 ;",
          "de votre c\xF4t\xE9, un profil v\xE9rifi\xE9 rassure les repreneurs sur le s\xE9rieux de votre annonce."
        ),
        "Gardez la mesure : une identit\xE9 v\xE9rifi\xE9e dit **qui** est la personne, pas si elle a les moyens d'acheter ni si son projet tient la route. Cela ne remplace ni vos questions sur son financement, ni l'engagement de confidentialit\xE9 avant d'ouvrir vos documents.",
        "La v\xE9rification se trouve du c\xF4t\xE9 des profils. En cas de difficult\xE9, la page Contact permet d'\xE9crire \xE0 l'\xE9quipe."
      ),
      en: p(
        "On Globly, **profiles** can carry **identity verification**. It shows that the person has proved who they are.",
        "For you as a seller, it is a useful marker:",
        ul(
          "before replying to a buyer, open their profile and see whether it is verified;",
          "on your side, a verified profile reassures buyers that your listing is genuine."
        ),
        "Keep it in proportion: a verified identity tells you **who** the person is, not whether they can afford to buy or whether their project holds up. It replaces neither your questions about their financing nor the confidentiality agreement before you open your documents.",
        "Verification is found on the profile side. If you run into trouble, the Contact page lets you write to the team."
      )
    },
    keywords: {
      fr: [
        "verification d identite",
        "verifier mon identite",
        "identite verifiee",
        "profil verifie",
        "badge verifie",
        "mon profil",
        "profil du repreneur",
        "piece d identite",
        "carte d identite",
        "faux profil",
        "verifier un repreneur",
        "compte verifie"
      ],
      en: [
        "identity verification",
        "verify my identity",
        "verified identity",
        "verified profile",
        "verified badge",
        "my profile",
        "buyer s profile",
        "id document",
        "identity card",
        "fake profile",
        "verify a buyer",
        "verified account"
      ]
    },
    related: ["repreneur-serieux", "contact-repreneur-globly", "contacter-equipe"]
  },
  {
    id: "contacter-equipe",
    step: 0,
    question: { fr: "Comment contacter l'\xE9quipe Globly ?", en: "How do I contact the Globly team?" },
    answer: {
      fr: p(
        "Pour joindre l'\xE9quipe de Globly, passez par la page **Contact** du site.",
        "Pour \xEAtre aid\xE9 plus vite, pr\xE9cisez dans votre message :",
        ul(
          "ce que vous cherchiez \xE0 faire ;",
          "ce qui s'est pass\xE9 \xE0 la place ;",
          "l'annonce concern\xE9e, s'il s'agit d'une annonce."
        ),
        "Pour votre abonnement, vous pouvez le g\xE9rer et le r\xE9silier vous-m\xEAme depuis la page Formules.",
        "Et pour toute question sur la vente elle-m\xEAme (vos chiffres, votre prix, vos documents), je suis l\xE0 : posez-la-moi avec vos mots."
      ),
      en: p(
        "To reach the Globly team, use the site's **Contact** page.",
        "To get help faster, say in your message:",
        ul(
          "what you were trying to do;",
          "what happened instead;",
          "which listing is concerned, if it is about a listing."
        ),
        "For your subscription, you can manage and cancel it yourself from the Plans page.",
        "And for any question about the sale itself (your figures, your price, your documents), I'm here: ask me in your own words."
      )
    },
    keywords: {
      fr: [
        "contacter l equipe",
        "contacter globly",
        "page contact",
        "service client",
        "support",
        "assistance",
        "parler a quelqu un",
        "parler a un humain",
        "j ai un probleme",
        "ca ne marche pas",
        "bug",
        "signaler un probleme",
        "reclamation",
        "joindre l equipe"
      ],
      en: [
        "contact the team",
        "contact globly",
        "contact page",
        "customer service",
        "support",
        "help desk",
        "talk to someone",
        "talk to a human",
        "i have a problem",
        "it does not work",
        "bug",
        "report a problem",
        "complaint",
        "reach the team"
      ]
    },
    related: ["formules-globly", "verification-identite", "par-ou-commencer"]
  }
];

// src/components/assistant/engine/normalize.ts
function normalizeText(s) {
  return s.toLowerCase().replace(/œ/g, "oe").replace(/æ/g, "ae").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();
}

// src/components/assistant/engine/search.ts
var STOPWORDS = /* @__PURE__ */ new Set([
  "le",
  "la",
  "les",
  "un",
  "une",
  "des",
  "du",
  "de",
  "et",
  "ou",
  "en",
  "au",
  "aux",
  "ce",
  "ces",
  "cet",
  "cette",
  "que",
  "qui",
  "quoi",
  "est",
  "sont",
  "mon",
  "ma",
  "mes",
  "son",
  "sa",
  "ses",
  "je",
  "il",
  "elle",
  "on",
  "nous",
  "vous",
  "pour",
  "par",
  "sur",
  "dans",
  "avec",
  "comment",
  "quel",
  "quelle",
  "quels",
  "quelles",
  "faut",
  "faire",
  "dois",
  "peut",
  "ca",
  "se",
  "ne",
  "pas",
  "plus",
  "tout",
  "avant",
  "the",
  "an",
  "of",
  "and",
  "or",
  "to",
  "in",
  "on",
  "is",
  "are",
  "my",
  "your",
  "do",
  "does",
  "what",
  "how",
  "which",
  "for",
  "with",
  "it",
  "be",
  "can",
  "should",
  "need",
  "me",
  "we",
  "you",
  "that",
  "this",
  "when",
  "who",
  "why",
  "at",
  "by"
]);
var MIN_SCORE = 1;
var QUESTION_WORD = 0.5;
var SAME_QUESTION = 10;
function matches(padded, keyword) {
  if (!keyword) return false;
  const single = !keyword.includes(" ");
  if (single && keyword.length <= 3) return padded.includes(` ${keyword} `);
  return padded.includes(` ${keyword}`);
}
function weight(keyword) {
  const words = keyword.split(" ").length;
  return words === 1 ? 1 : 1 + words;
}
function scoreEntry(text, entry, lang) {
  const padded = ` ${text} `;
  let score = 0;
  const seen = /* @__PURE__ */ new Set();
  for (const raw of entry.keywords[lang] ?? []) {
    const keyword = normalizeText(raw);
    if (seen.has(keyword)) continue;
    seen.add(keyword);
    if (matches(padded, keyword)) score += weight(keyword);
  }
  const question = normalizeText(entry.question[lang] ?? "");
  if (question && question === text) return score + SAME_QUESTION;
  for (const word of new Set(question.split(" "))) {
    if (word.length < 2 || STOPWORDS.has(word) || seen.has(word)) continue;
    if (matches(padded, word)) score += QUESTION_WORD;
  }
  return score;
}
function rank(text, lang, entries) {
  return entries.map((entry, index) => ({ entry, score: scoreEntry(text, entry, lang), index })).filter((hit) => hit.score >= MIN_SCORE).sort((a, b) => b.score - a.score || a.index - b.index).map(({ entry, score }) => ({ entry, score }));
}
function searchKnowledge(text, lang, entries) {
  const normalized = normalizeText(text);
  if (!normalized) return { hits: [], confidence: "none", candidates: [] };
  let hits = rank(normalized, lang, entries);
  if (hits.length === 0) hits = rank(normalized, lang === "fr" ? "en" : "fr", entries);
  if (hits.length === 0) return { hits, confidence: "none", candidates: [] };
  const [first, second] = hits;
  if (!second || first.score >= second.score * 1.5 && first.score - second.score >= 1) {
    return { hits, confidence: "sure", candidates: [first.entry] };
  }
  const close = hits.filter((hit) => hit.score >= first.score * 0.6).slice(0, 3);
  return { hits, confidence: "ambiguous", candidates: close.map((hit) => hit.entry) };
}

// src/components/assistant/engine/industriesFr.ts
var INDUSTRIES_FR = {
  "Automotive Sales / Maintenance": "Vente / Maintenance Automobile",
  "Web Agency / SEO": "Agence Web / SEO",
  "Staffing Agency": "Agence d'Int\xE9rim",
  "Communication Agency": "Agence de Communication",
  "Modeling Agency": "Agence de Mannequins",
  "Security Agency": "Agence de S\xE9curit\xE9",
  "Travel Agency": "Agence de Voyage",
  "Real Estate Agency": "Agence Immobili\xE8re",
  "Matchmaking Agency": "Agence Matrimoniale",
  "Pet Food": "Alimentation Animale",
  "General Grocery": "Alimentation G\xE9n\xE9rale",
  "Ambulance Services": "Ambulances",
  "Landscaping": "Am\xE9nagement Paysager",
  "Pet Store": "Animalerie",
  "Events / Entertainment": "Animation / \xC9v\xE9nementiel",
  "Antique Dealer": "Antiquaire",
  "Beekeeping": "Apiculture",
  "Gunsmith": "Armurerie",
  "Craftsmanship": "Artisanat",
  "Elevator Services": "Ascensoriste",
  "Insurance": "Assurance",
  "Driving School": "Auto-\xE9cole",
  "Bar": "Bar",
  "Hookah Lounge": "Bar \xE0 Chicha",
  "Cocktail Bar": "Bar \xE0 Cocktails",
  "Juice Bar": "Bar \xE0 Jus",
  "Nail Salon": "Bar \xE0 Ongles",
  "Salad Bar": "Bar \xE0 Salades",
  "Teeth Whitening": "Bar \xE0 Sourire",
  "Wine Bar": "Bar \xE0 Vins",
  "Construction / Civil Engineering": "B\xE2timent / Travaux Publics",
  "Bazaar": "Bazar",
  "Jewelry / Watchmaking": "Bijouterie / Horlogerie",
  "Ticketing": "Billetterie",
  "Biscuit Factory": "Biscuiterie",
  "Laundry": "Blanchisserie",
  "Butcher Shop": "Boucherie",
  "Horse Meat Butcher": "Boucherie Chevaline",
  "Butcher-Delicatessen": "Boucherie-Charcuterie",
  "Bakery": "Boulangerie",
  "Bakery-Pastry": "Boulangerie-P\xE2tisserie",
  "Bowling": "Bowling",
  "Brasserie": "Brasserie",
  "Craft Brewery": "Brasserie Artisanale",
  "DIY Store": "Bricolage",
  "Second-hand Dealer": "Brocanteur",
  "Engineering Office": "Bureau d'\xC9tudes",
  "Architecture Firm": "Cabinet d'Architecte",
  "Law Firm": "Cabinet d'Avocat",
  "Accounting Firm": "Cabinet d'Expertise Comptable",
  "Consulting Firm": "Cabinet de Conseil",
  "Recruitment Firm": "Cabinet de Recrutement",
  "Dental Clinic": "Cabinet Dentaire",
  "Nursing Clinic": "Cabinet Infirmier",
  "Medical Clinic": "Cabinet M\xE9dical",
  "Paramedical Clinic": "Cabinet Param\xE9dical",
  "Veterinary Clinic": "Cabinet V\xE9t\xE9rinaire",
  "Cafeteria": "Caf\xE9t\xE9ria",
  "Motorhome Sales/Rental": "Camping-cars (Vente/Location)",
  "Camping": "Camping",
  "Body Shop": "Carrosserie",
  "Car Scrapyard": "Casse Automobile",
  "Beer Cellar": "Cave \xE0 Bi\xE8res",
  "Cigar Cellar": "Cave \xE0 Cigares",
  "Wine Cellar": "Cave \xE0 Vins",
  "Auto Center": "Centre Auto",
  "Call Center": "Centre d'Appels",
  "Hearing Aid Center": "Centre Auditif",
  "Weight Loss Center": "Centre d'Amincissement",
  "Tanning Salon": "Centre de Bronzage",
  "Technical Inspection": "Centre de Contr\xF4le Technique",
  "Training Center": "Centre de Formation",
  "Thalassotherapy Center": "Centre de Thalassoth\xE9rapie",
  "Equestrian Center": "Centre \xC9questre",
  "Ceramics": "C\xE9ramique",
  "Guest House": "Chambre d'H\xF4tes",
  "Delicatessen": "Charcuterie",
  "Deli-Catering": "Charcuterie-Traiteur",
  "Carpentry": "Charpente",
  "Boilermaking": "Chaudronnerie",
  "Heating Engineer": "Chauffagiste",
  "Shoe Store": "Chaussures",
  "Chocolate Shop": "Chocolaterie",
  "E-cigarettes (CBD)": "Cigarettes \xC9lectroniques (CBD)",
  "Cinema": "Cin\xE9ma",
  "Aesthetic Clinic": "Clinique Esth\xE9tique",
  "Coaching": "Coaching",
  "Hairdressing": "Coiffure",
  "Home Hairdressing": "Coiffure \xE0 Domicile",
  "Afro Hair": "Coiffure Afro",
  "Barber Shop": "Coiffure Homme / Barbier",
  "Sports Goods": "Commerce de Sport",
  "Wholesale": "Commerce de Gros",
  "Fair Trade": "Commerce \xC9quitable",
  "Car Dealer": "Concessionnaire Auto",
  "Motorcycle Dealer": "Concessionnaire Moto",
  "Concierge Service": "Conciergerie",
  "Confectionery": "Confiserie",
  "Shoe Repair": "Cordonnerie",
  "Cosmetics": "Cosm\xE9tiques",
  "Brokerage": "Courtage",
  "Roofing": "Couverture",
  "Coworking": "Coworking",
  "Daycare": "Cr\xE8che",
  "Creperie": "Cr\xEAperie",
  "Watercress Farm": "Cressonni\xE8re",
  "Kitchen Designer": "Cuisiniste",
  "Cybercafe": "Cybercaf\xE9",
  "IT Repair": "D\xE9pannage Informatique",
  "Pest Control": "D\xE9ratisation / D\xE9sinsectisation",
  "Dermatology": "Dermatologie",
  "Interior Design": "Design d'Int\xE9rieur",
  "Dietetics": "Di\xE9t\xE9tique",
  "Nightclub / Club": "Discoth\xE8que / Club",
  "Dry Cleaning": "Pressing",
  "Drugstore": "Droguerie",
  "E-commerce": "E-commerce",
  "E-learning": "E-learning",
  "Cabinetmaking": "\xC9b\xE9nisterie",
  "Lighting": "\xC9clairage",
  "Dance School": "\xC9cole de Danse",
  "Language School": "\xC9cole de Langues",
  "Music School": "\xC9cole de Musique",
  "Publishing": "\xC9dition",
  "Electricity": "\xC9lectricit\xE9",
  "Livestock Farming": "\xC9levage",
  "Packaging": "Emballage",
  "Renewable Energy": "\xC9nergies Renouvelables",
  "Grocery Store": "\xC9picerie",
  "Late-night Grocery": "\xC9picerie de Nuit",
  "Fine Foods": "\xC9picerie Fine",
  "Spices / Condiments": "\xC9pices / Condiments",
  "Home Equipment": "\xC9quipement de la Maison",
  "Medical Equipment": "\xC9quipement M\xE9dical",
  "Leisure Space": "Espace de Loisirs",
  "Storage Space": "Espace de Stockage",
  "Aesthetics": "Esth\xE9tique",
  "Accounting Expert": "Expert-Comptable",
  "Real Estate Appraisal": "Expertise Immobili\xE8re",
  "Materials Extraction": "Extraction de Mat\xE9riaux",
  "Furniture Manufacturing": "Fabrication de Meubles",
  "Fast Food": "Restauration Rapide",
  "Ironwork": "Ferronnerie",
  "Florist": "Fleuriste",
  "Embroidery / Printing": "Flocage / Broderie",
  "Food Truck": "Food Truck",
  "Drilling": "Forage",
  "Professional Training": "Formation Professionnelle",
  "Chippy": "Friterie",
  "Cheese Shop": "Fromagerie",
  "Fruits and Vegetables": "Fruits et L\xE9gumes",
  "Funeral Home": "Pompes Fun\xE8bres",
  "Art Gallery": "Galerie d'Art",
  "Car Garage": "Garage Auto",
  "Motorcycle Garage": "Garage Moto",
  "Childcare": "Garde d'Enfants",
  "Security Services": "Gardiennage",
  "G\xEEte": "G\xEEte",
  "Ice Cream Parlor": "Glacier",
  "Golf": "Golf",
  "Engraver": "Graveur",
  "Herbalism": "Herboristerie",
  "Holography": "Holographie",
  "Hotel": "H\xF4tel",
  "Boutique Hotel": "H\xF4tel de Charme",
  "Hotel-Restaurant": "H\xF4tel-Restaurant",
  "Oyster Farm": "Ostr\xE9iculture",
  "Printing": "Imprimerie",
  "IT Sales/Repair": "Informatique (Vente/R\xE9paration)",
  "Engineering": "Ing\xE9nierie",
  "Professional Integration": "Insertion Professionnelle",
  "Thermal Installation": "Installation Thermique",
  "Beauty Institute": "Institut de Beaut\xE9",
  "Massage Institute": "Institut de Massage",
  "Spa": "Spa",
  "Insulation": "Isolation",
  "Garden Center": "Jardinerie",
  "Video Games": "Jeux Vid\xE9o",
  "Toys": "Jouets",
  "Fruit Juice / Smoothies": "Jus de Fruits / Smoothies",
  "Kebab": "Kebab",
  "Physio / Osteopathy": "Kin\xE9sith\xE9rapie / Ost\xE9opathie",
  "Kiosk": "Kiosque",
  "Analysis Laboratory": "Laboratoire d'Analyses",
  "Laundromat": "Laverie Automatique",
  "Bookstore": "Librairie",
  "Lingerie": "Lingerie",
  "Bedding": "Literie",
  "Delivery": "Livraison",
  "Equipment Rental": "Location de Mat\xE9riel",
  "Boat Rental": "Location de Bateaux",
  "Bicycle Rental": "Location de V\xE9los",
  "Vehicle Rental": "Location de V\xE9hicules",
  "Video/Game Rental": "Location Vid\xE9o/Jeux",
  "Logistics": "Logistique",
  "Eyewear": "Lunetterie",
  "Masonry": "Ma\xE7onnerie",
  "Home Support": "Maintien \xE0 Domicile",
  "Manicure": "Manucure",
  "Market Gardening": "Mara\xEEchage",
  "Marble Work": "Marbrerie",
  "Property Dealer": "Marchand de Biens",
  "Leather Goods": "Maroquinerie",
  "Massage": "Massage",
  "Agricultural Equipment": "Mat\xE9riel Agricole",
  "Hardware": "Mat\xE9riel Informatique (Hardware)",
  "Building Materials": "Mat\xE9riaux de Construction",
  "Precision Mechanics": "M\xE9canique de Pr\xE9cision",
  "Joinery": "Menuiserie",
  "Metalwork": "M\xE9tallerie",
  "Haberdashery": "Mercerie",
  "Micro-daycare": "Micro-cr\xE8che",
  "Glasswork": "Miroiterie",
  "Modeling": "Mod\xE9lisme",
  "Motorcycle School": "Moto-\xE9cole",
  "Museum": "Mus\xE9e",
  "Music Hall": "Music-hall",
  "Boating": "Nautisme",
  "Cleaning / Maintenance": "Nettoyage / Entretien",
  "Industrial Cleaning": "Nettoyage Industriel",
  "Notary": "Notaire",
  "Optician": "Opticien",
  "Goldsmith": "Orf\xE8vrerie",
  "Event Planning": "Organisation d'\xC9v\xE9nements",
  "Orthopedics": "Orthop\xE9die",
  "Shellfish Farming": "Conchyliculture",
  "Stationery": "Papeterie",
  "Parapharmacy": "Parapharmacie",
  "Amusement Park": "Parc d'Attractions",
  "Leisure Park": "Parc de Loisirs",
  "Zoo": "Parc Animalier / Zoo",
  "Perfumery": "Parfumerie",
  "Pastry": "P\xE2tisserie",
  "Chiropody": "P\xE9dicurie-Podologie",
  "Painting": "Peinture",
  "Animal Pension": "Pension Animale",
  "Nursery": "P\xE9pini\xE8re",
  "Pharmacy": "Pharmacie",
  "Photographer": "Photographe",
  "Fish Farming": "Pisciculture",
  "Pool Construction": "Pisciniste",
  "Pizzeria": "Pizzeria",
  "Plastering": "Pl\xE2trerie",
  "Plumbing": "Plomberie",
  "Fish Market": "Poissonnerie",
  "Poultry Farm": "\xC9levage de Volailles",
  "Dry Cleaner": "Pressing",
  "Greengrocer": "Primeur",
  "Audiovisual Production": "Production Audiovisuelle",
  "Regional Products": "Produits R\xE9gionaux",
  "Prosthetics": "Proth\xE9siste",
  "Children's Wear": "Pr\xEAt-\xE0-porter Enfants",
  "Women's Wear": "Pr\xEAt-\xE0-porter Femmes",
  "Men's Wear": "Pr\xEAt-\xE0-porter Hommes",
  "Psychoanalyst": "Psychanalyste",
  "Psychologist": "Psychologue",
  "Pub": "Pub",
  "Hardware Store": "Quincaillerie",
  "Metal Recovery": "R\xE9cup\xE9ration de M\xE9taux",
  "Recycling": "Recyclage",
  "Renovation": "R\xE9novation",
  "Car Repair": "R\xE9paration Automobile",
  "Ironing": "Repassage",
  "Reprography": "Reprographie",
  "Collective Catering": "Restauration Collective",
  "Corporate Catering": "Restauration d'Entreprise",
  "Restaurant": "Restaurant",
  "Asian Restaurant": "Restaurant Asiatique",
  "Beach Restaurant": "Restaurant de Plage",
  "Gastronomic Restaurant": "Restaurant Gastronomique",
  "Italian Restaurant": "Restaurant Italien",
  "Oriental Restaurant": "Restaurant Oriental",
  "Panoramic Restaurant": "Restaurant Panoramique",
  "Pizzeria Restaurant": "Restaurant Pizzeria",
  "Traditional Restaurant": "Restaurant Traditionnel",
  "Tailoring": "Retouche / Couture",
  "Flooring": "Rev\xEAtements de Sols",
  "Rotisserie": "R\xF4tisserie",
  "Arcade": "Salle d'Arcade",
  "Climbing Gym": "Salle d'Escalade",
  "Concert Hall": "Salle de Concert",
  "Reception Hall": "Salle de R\xE9ception",
  "Sports / Fitness Club": "Salle de Sport / Fitness",
  "Hair Salon": "Salon de Coiffure",
  "Massage Salon": "Salon de Massage",
  "Tea Room": "Salon de Th\xE9",
  "Sandwich Shop": "Sandwicherie",
  "Soap Making": "Savonnerie",
  "Sawmill": "Scierie",
  "Screen Printing": "S\xE9rigraphie",
  "Greenhouse": "Serre",
  "Personal Services": "Services \xE0 la Personne",
  "Business Services": "Services aux Entreprises",
  "Locksmith": "Serrurerie",
  "Sex Shop": "Sex Shop",
  "Snack": "Snack",
  "Discount Store": "Soldeur / Destockage",
  "Sophrology": "Sophrologie",
  "Welding": "Soudure",
  "Tutoring": "Soutien Scolaire",
  "Souvenirs": "Souvenirs",
  "Gas Station": "Station-Service",
  "Recording Studio": "Studio d'Enregistrement",
  "Tattoo Studio": "Studio de Tatouage",
  "Convenience Store": "Sup\xE9rette",
  "Supermarket": "Supermarch\xE9",
  "Surveillance / Security": "Surveillance / S\xE9curit\xE9",
  "Tobacco": "Tabac",
  "Tobacco-Lotto": "Tabac-Loto",
  "Tobacco-Press": "Tabac-Presse",
  "Stone Cutting": "Taille de Pierre",
  "Tannery": "Tannerie",
  "Tapestry": "Tapisserie",
  "Tattoo / Piercing": "Tatouage / Piercing",
  "Dyeing": "Teinturerie",
  "Telecommunications": "T\xE9l\xE9communications",
  "Telephony": "T\xE9l\xE9phonie",
  "Tennis": "Tennis",
  "Theater": "Th\xE9\xE2tre",
  "Thermal Baths": "Thermes",
  "Grooming": "Toilettage",
  "Topography": "Topographie",
  "Roasting": "Torr\xE9faction",
  "Tractor Sales": "Vente de Tracteurs",
  "Translation": "Traduction",
  "Catering": "Traiteur",
  "Goods Transport": "Transport de Marchandises",
  "Passenger Transport": "Transport de Personnes",
  "Express Transport": "Transport Express",
  "Public Works": "Travaux Publics",
  "Tripe Shop": "Triperie",
  "Barter": "Troc / D\xE9p\xF4t-vente",
  "Workwear": "V\xEAtements de Travail",
  "Video Club": "Vid\xE9o Club",
  "Vineyard": "Vignoble",
  "Viticulture": "Viticulture",
  "Glassware": "Verrerie",
  "Poultry Dealer": "Volailler",
  "Webdesign": "Webdesign",
  "Yoga": "Yoga",
  "Tech / AI": "Tech & IA",
  "Agriculture": "Agriculture",
  "Healthcare": "Sant\xE9",
  "Education": "\xC9ducation",
  "Finance": "Finance",
  "Industry / Manufacturing": "Industrie",
  "Retail": "Commerce",
  "Fashion / Textile": "Mode & Textile",
  "Beauty / Wellness": "Beaut\xE9 & Bien-\xEAtre",
  "Sport / Leisure": "Sport & Loisirs",
  "Tourism / Hospitality": "Tourisme & H\xF4tellerie",
  "Culture / Art": "Culture & Art",
  "Media / Communication": "M\xE9dias & Communication",
  "Real Estate": "Immobilier",
  "Transport": "Transport",
  "Energy": "\xC9nergie",
  "Environment": "Environnement",
  "Services": "Services",
  "Automotive": "Automobile",
  "Other": "Autre",
  "Fast Food Restaurant": "Restaurant de Restauration Rapide"
};

// src/components/assistant/engine/industryMatch.ts
var MAX_SUGGESTIONS = 4;
var SYNONYMS = {
  "resto": ["Restaurant", "Traditional Restaurant", "Brasserie"],
  "restaurateur": ["Restaurant", "Traditional Restaurant", "Brasserie"],
  "bistrot": ["Brasserie", "Restaurant", "Bar"],
  "bistro": ["Brasserie", "Restaurant", "Bar"],
  "cafe": ["Bar", "Brasserie", "Tea Room"],
  "cafe restaurant": ["Brasserie", "Restaurant", "Bar"],
  "coffee shop": ["Tea Room", "Bar", "Cafeteria"],
  "bar tabac": ["Tobacco", "Bar", "Tobacco-Press", "Tobacco-Lotto"],
  "tabac": ["Tobacco", "Tobacco-Press", "Tobacco-Lotto"],
  "buraliste": ["Tobacco", "Tobacco-Press", "Tobacco-Lotto"],
  "tobacconist": ["Tobacco", "Tobacco-Press", "Tobacco-Lotto"],
  "pizzeria": ["Pizzeria", "Pizzeria Restaurant", "Italian Restaurant"],
  "pizza": ["Pizzeria", "Pizzeria Restaurant", "Italian Restaurant"],
  "pizzaiolo": ["Pizzeria", "Pizzeria Restaurant", "Italian Restaurant"],
  "burger": ["Fast Food", "Fast Food Restaurant", "Snack"],
  "tacos": ["Fast Food", "Snack", "Kebab"],
  "sandwich": ["Sandwich Shop", "Snack", "Fast Food"],
  "traiteur": ["Catering", "Deli-Catering"],
  "caterer": ["Catering", "Deli-Catering"],
  "coiffeur": ["Hairdressing", "Hair Salon", "Barber Shop"],
  "coiffeuse": ["Hairdressing", "Hair Salon", "Home Hairdressing"],
  "hairdresser": ["Hairdressing", "Hair Salon", "Barber Shop"],
  "barbier": ["Barber Shop", "Hairdressing", "Hair Salon"],
  "barber": ["Barber Shop", "Hairdressing", "Hair Salon"],
  "boulanger": ["Bakery", "Bakery-Pastry"],
  "boulangere": ["Bakery", "Bakery-Pastry"],
  "baker": ["Bakery", "Bakery-Pastry"],
  "patissier": ["Pastry", "Bakery-Pastry", "Chocolate Shop"],
  "boucher": ["Butcher Shop", "Butcher-Delicatessen"],
  "butcher": ["Butcher Shop", "Butcher-Delicatessen"],
  "charcutier": ["Delicatessen", "Butcher-Delicatessen", "Deli-Catering"],
  "garage": ["Car Garage", "Car Repair", "Motorcycle Garage"],
  "garagiste": ["Car Garage", "Car Repair", "Auto Center"],
  "mecanicien": ["Car Garage", "Car Repair", "Auto Center"],
  "mecano": ["Car Garage", "Car Repair", "Auto Center"],
  "mechanic": ["Car Garage", "Car Repair", "Auto Center"],
  "carrossier": ["Body Shop", "Car Repair"],
  "fleuriste": ["Florist", "Garden Center"],
  "fleurs": ["Florist", "Garden Center"],
  "flower": ["Florist", "Garden Center"],
  "epicier": ["Grocery Store", "General Grocery", "Fine Foods", "Convenience Store"],
  "epicerie": ["Grocery Store", "Fine Foods", "Late-night Grocery", "General Grocery"],
  "grocer": ["Grocery Store", "General Grocery", "Greengrocer"],
  "grocery": ["Grocery Store", "General Grocery", "Late-night Grocery", "Convenience Store"],
  "superette": ["Convenience Store", "Grocery Store", "Supermarket"],
  "primeur": ["Greengrocer", "Fruits and Vegetables"],
  "fromager": ["Cheese Shop", "Fine Foods"],
  "poissonnier": ["Fish Market"],
  "caviste": ["Wine Cellar", "Wine Bar", "Beer Cellar"],
  "institut de beaute": ["Beauty Institute", "Aesthetics", "Nail Salon"],
  "estheticienne": ["Beauty Institute", "Aesthetics", "Nail Salon"],
  "beautician": ["Beauty Institute", "Aesthetics", "Nail Salon"],
  "beauty salon": ["Beauty Institute", "Aesthetics", "Nail Salon"],
  "onglerie": ["Nail Salon", "Manicure", "Beauty Institute"],
  "plombier": ["Plumbing", "Heating Engineer"],
  "plumber": ["Plumbing", "Heating Engineer"],
  "chauffagiste": ["Heating Engineer", "Plumbing", "Thermal Installation"],
  "electricien": ["Electricity"],
  "electrician": ["Electricity"],
  "macon": ["Masonry", "Construction / Civil Engineering", "Renovation"],
  "builder": ["Construction / Civil Engineering", "Masonry", "Renovation"],
  "btp": ["Construction / Civil Engineering", "Public Works", "Masonry"],
  "menuisier": ["Joinery", "Carpentry", "Cabinetmaking"],
  "carpenter": ["Carpentry", "Joinery", "Cabinetmaking"],
  "charpentier": ["Carpentry", "Roofing", "Joinery"],
  "couvreur": ["Roofing", "Carpentry"],
  "roofer": ["Roofing", "Carpentry"],
  "peintre": ["Painting", "Renovation", "Plastering"],
  "painter": ["Painting", "Renovation", "Plastering"],
  "serrurier": ["Locksmith", "Metalwork"],
  "paysagiste": ["Landscaping", "Garden Center", "Nursery"],
  "jardinier": ["Landscaping", "Garden Center", "Nursery"],
  "gardener": ["Landscaping", "Garden Center", "Nursery"],
  "opticien": ["Optician", "Eyewear"],
  "lunettes": ["Optician", "Eyewear"],
  "pharmacien": ["Pharmacy", "Parapharmacy"],
  "chemist": ["Pharmacy", "Parapharmacy"],
  "libraire": ["Bookstore", "Stationery"],
  "bijoutier": ["Jewelry / Watchmaking", "Goldsmith"],
  "jeweller": ["Jewelry / Watchmaking", "Goldsmith"],
  "jeweler": ["Jewelry / Watchmaking", "Goldsmith"],
  "vetements": ["Women's Wear", "Men's Wear", "Children's Wear"],
  "pret a porter": ["Women's Wear", "Men's Wear", "Children's Wear"],
  "clothing": ["Women's Wear", "Men's Wear", "Children's Wear"],
  "clothes": ["Women's Wear", "Men's Wear", "Children's Wear"],
  "hotelier": ["Hotel", "Hotel-Restaurant", "Boutique Hotel"],
  "chambres d hotes": ["Guest House", "G\xEEte"],
  "bed and breakfast": ["Guest House", "G\xEEte"],
  "taxi": ["Passenger Transport"],
  "vtc": ["Passenger Transport"],
  "transporteur": ["Goods Transport", "Express Transport", "Logistics"],
  "kine": ["Physio / Osteopathy", "Paramedical Clinic"],
  "osteopathe": ["Physio / Osteopathy", "Paramedical Clinic"],
  "dentiste": ["Dental Clinic"],
  "dentist": ["Dental Clinic"],
  "veterinaire": ["Veterinary Clinic"],
  "vet": ["Veterinary Clinic"],
  "infirmier": ["Nursing Clinic", "Home Support"],
  "infirmiere": ["Nursing Clinic", "Home Support"],
  "comptable": ["Accounting Firm", "Accounting Expert"],
  "accountant": ["Accounting Firm", "Accounting Expert"],
  "avocat": ["Law Firm"],
  "lawyer": ["Law Firm"],
  "agent immobilier": ["Real Estate Agency", "Property Dealer"],
  "immobilier": ["Real Estate Agency", "Real Estate Appraisal", "Property Dealer"],
  "estate agent": ["Real Estate Agency", "Property Dealer"],
  "salle de sport": ["Sports / Fitness Club", "Climbing Gym"],
  "gym": ["Sports / Fitness Club", "Climbing Gym"],
  "fitness": ["Sports / Fitness Club"],
  "boite de nuit": ["Nightclub / Club", "Bar"],
  "discotheque": ["Nightclub / Club"],
  "pressing": ["Dry Cleaning", "Laundry", "Laundromat"],
  "laverie": ["Laundromat", "Laundry", "Dry Cleaning"],
  "menage": ["Cleaning / Maintenance", "Industrial Cleaning", "Personal Services"],
  "boutique en ligne": ["E-commerce"],
  "site internet": ["E-commerce", "Web Agency / SEO", "Webdesign"],
  "online shop": ["E-commerce"],
  "web": ["Web Agency / SEO", "Webdesign", "E-commerce"],
  "tatoueur": ["Tattoo Studio", "Tattoo / Piercing"],
  "toiletteur": ["Grooming", "Pet Store"],
  "cordonnier": ["Shoe Repair"],
  "glacier": ["Ice Cream Parlor"],
  "chocolatier": ["Chocolate Shop", "Confectionery"],
  "photographe": ["Photographer"],
  "auto ecole": ["Driving School", "Motorcycle School"],
  "creche": ["Daycare", "Micro-daycare", "Childcare"],
  "vape": ["E-cigarettes (CBD)"],
  "cbd": ["E-cigarettes (CBD)"],
  "bar": ["Bar", "Cocktail Bar", "Wine Bar", "Pub"],
  "pub": ["Pub", "Bar"],
  "hotel": ["Hotel", "Hotel-Restaurant", "Boutique Hotel"],
  "spa": ["Spa", "Massage Institute", "Beauty Institute"]
};
var GENERIC = /* @__PURE__ */ new Set([
  "commerce",
  "commercant",
  "commercante",
  "magasin",
  "boutique",
  "vente",
  "centre",
  "salon",
  "cabinet",
  "agence",
  "service",
  "services",
  "location",
  "entreprise",
  "societe",
  "affaire",
  "petit",
  "petite",
  "fonds",
  "local",
  "atelier",
  "institut",
  "studio",
  "salle",
  "espace",
  "store",
  "shop",
  "center",
  "business",
  "company",
  "firm",
  "agency",
  "small",
  "sales",
  "rental",
  "clinic",
  "office",
  "mon",
  "ma",
  "mes",
  "une",
  "des",
  "les",
  "the",
  "and",
  "for",
  "avec",
  "dans",
  "pour",
  "sur"
]);
var tokensOf = (label) => label.split(" ").filter((token) => token.length >= 3 && !GENERIC.has(token));
var INDEX = INDUSTRIES.map((value) => {
  const en = normalizeText(value);
  const fr = normalizeText(INDUSTRIES_FR[value] ?? value);
  return { value, en, fr, enTokens: tokensOf(en), frTokens: tokensOf(fr) };
});
var KNOWN = new Set(INDUSTRIES);
function sameWord(a, b) {
  if (a === b) return true;
  const short = Math.min(a.length, b.length);
  if (short < 5) return false;
  let common = 0;
  while (common < short && a[common] === b[common]) common++;
  return common >= 5 && common >= short * 0.6;
}
function labelScore(query, queryTokens, label, labelTokens) {
  if (label === query) return 90;
  if (queryTokens.length === 0 || labelTokens.length === 0) return 0;
  const matched = queryTokens.filter((q) => labelTokens.some((l) => sameWord(q, l)));
  if (matched.length === 0) return 0;
  const exact = matched.filter((q) => labelTokens.includes(q)).length;
  return matched.length / queryTokens.length * 40 + matched.length / labelTokens.length * 20 + exact * 5;
}
function suggestIndustries(metier, lang) {
  const query = normalizeText(metier);
  if (!query) return [];
  const padded = ` ${query} `;
  const queryTokens = tokensOf(query);
  const scores = /* @__PURE__ */ new Map();
  const bump = (value, score) => {
    if (KNOWN.has(value) && score > (scores.get(value) ?? 0)) scores.set(value, score);
  };
  for (const [term, values] of Object.entries(SYNONYMS)) {
    if (!padded.includes(` ${term} `)) continue;
    values.forEach((value, rank2) => bump(value, 100 + term.length - rank2 * 3));
  }
  for (const item of INDEX) {
    const en = labelScore(query, queryTokens, item.en, item.enTokens);
    const fr = labelScore(query, queryTokens, item.fr, item.frTokens);
    const score = Math.max(en + (lang === "en" ? 1 : 0), fr + (lang === "fr" ? 1 : 0));
    if (score > 1) bump(item.value, score);
  }
  return [...scores.entries()].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length || a[0].localeCompare(b[0])).slice(0, MAX_SUGGESTIONS).map(([value]) => value);
}
export {
  INDUSTRIES,
  INDUSTRIES_FR,
  KNOWLEDGE,
  budgetLabel,
  hasCriteria,
  matchListing,
  normalizeText,
  parseBuyerProject,
  projectCompleteness,
  revenueLabel,
  searchKnowledge,
  suggestIndustries,
  toBuyerCriteria,
  zoneLabels
};
