// Icônes 3D Globly (générées avec Higgsfield, dans le style des illustrations
// du site : 3D douce et brillante, violet, blanc, touches dorées, petite étoile).
// Quand une icône a sa version 3D, elle s'affiche partout à la place du dessin
// au trait, à la même taille. Les icônes de commande (croix, flèches, chevrons,
// coche, plus…) restent au trait : elles doivent rester lisibles à 12-16 px et
// prendre la couleur du texte.
//
// Pour en ajouter une : déposer public/icones/<nom>.webp (128 px, fond
// transparent, recadré) et ajouter la ligne ci-dessous.
import { DEFS, type IconDef } from "./defs";

const ICONS_3D: [IconDef, string][] = [
  [DEFS.User, "compte"],
  [DEFS.Target, "boussole"],
  [DEFS.Phone, "telephone"],
  [DEFS.Bell, "cloche"],
  [DEFS.CreditCard, "carte-bancaire"],
  [DEFS.Palette, "palette"],
  [DEFS.Handshake, "poignee-de-main"],
  [DEFS.Store, "boutique"],
  [DEFS.Eye, "oeil"],
  [DEFS.ShieldCheck, "bouclier"],
  [DEFS.Heart, "coeur"],
  [DEFS.Rocket, "fusee"],
  [DEFS.MapPin, "epingle"],
  [DEFS.Users, "personnes"],
  [DEFS.Lock, "cadenas"],
  [DEFS.Search, "loupe"],
  [DEFS.FileText, "document"],
  [DEFS.Crown, "couronne"],
  [DEFS.Sparkles, "etincelles"],
  [DEFS.Mail, "enveloppe"],
  [DEFS.MessageCircle, "bulle"],
  [DEFS.Archive, "archive"],
  [DEFS.Globe, "globe"],
  [DEFS.Clock, "horloge"],
  [DEFS.Star, "etoile"],
  [DEFS.Binoculars, "jumelles"],
  [DEFS.Briefcase, "mallette"],
  [DEFS.Flame, "flamme"],
  [DEFS.TrendingUp, "tendance"],
  [DEFS.Wallet, "portefeuille"],
  [DEFS.Crosshair, "viseur"],
  [DEFS.LayoutGrid, "grille"],
  [DEFS.Download, "telechargement"],
  [DEFS.Send, "envoi"],
  [DEFS.Trash, "poubelle"],
  [DEFS.Info, "info"],
  [DEFS.BellRing, "cloche-sonne"],
  [DEFS.ChatTeardrop, "bulle-goutte"],
  [DEFS.Moon, "lune"],
  [DEFS.ShieldAlert, "bouclier-alerte"],
  [DEFS.Sun, "soleil"],
  [DEFS.UserCircle, "profil-rond"],
  [DEFS.UsersThree, "trois-personnes"],
];

export const ICON_3D = new Map<IconDef, string>(ICONS_3D.map(([def, name]) => [def, `/icones/${name}.webp`]));
