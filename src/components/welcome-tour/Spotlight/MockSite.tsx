import {
  Bell,
  Briefcase,
  ChatCircle,
  Crosshair,
  Globe,
  Handshake,
  Heart,
  Lock,
  MapPin,
  Plus,
  SquaresFour,
  Storefront,
  UsersThree,
  Coins,
} from '@/components/icons/ph';

// Maquette légère de l'interface Globly, jouée derrière la visite tant que la
// page d'essai n'a pas la vraie Navbar. Chaque élément que la visite montre
// porte data-tour="<id de la fonctionnalité>" : sur le vrai site, ce sont ces
// mêmes attributs qu'on posera sur les vrais boutons.

const NAV = [
  { id: 'marketplace', label: 'Marketplace', icon: Storefront },
  { id: 'radar', label: 'Prospection', icon: Crosshair },
  { id: 'projets', label: 'Projets', icon: Handshake },
  { id: undefined, label: 'Secteur', icon: UsersThree, desktopOnly: true },
  { id: undefined, label: 'Organismes utiles', icon: Briefcase, desktopOnly: true },
  { id: 'carte', label: 'Carte', icon: Globe },
  { id: undefined, label: 'Tableau de bord', icon: SquaresFour, active: true },
];

const LISTINGS = [
  { img: '/parcours/logo-boulangerie.webp', name: 'Boulangerie artisanale', place: 'Lyon 3e', price: '320 000 €', ca: '410 k€', tone: '#f5b400' },
  { img: '/parcours/logo-garage.webp', name: 'Garage auto & pneus', place: 'Nantes', price: '480 000 €', ca: '1,2 M€', tone: '#5955e8' },
  { img: '/parcours/logo-hotel.webp', name: 'Hôtel de charme 14 ch.', place: 'Annecy', price: '1,1 M€', ca: '860 k€', tone: '#34d399' },
];

export default function MockSite({ firstName }: { firstName: string }) {
  return (
    <div aria-hidden="true" className="fixed inset-0 overflow-hidden bg-[#07070d] text-white select-none">
      {/* décor : deux lueurs fixes, sans flou animé */}
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[520px] w-[820px] -translate-x-1/2 rounded-full opacity-60"
        style={{ background: 'radial-gradient(closest-side, rgba(89,85,232,0.35), transparent)' }} />
      <div className="pointer-events-none absolute -bottom-48 -right-40 h-[480px] w-[620px] rounded-full opacity-50"
        style={{ background: 'radial-gradient(closest-side, rgba(139,135,255,0.18), transparent)' }} />

      {/* barre de navigation en verre, comme la Navbar */}
      <nav className="absolute left-1/2 top-3 sm:top-6 w-[96%] sm:w-[94%] max-w-6xl -translate-x-1/2">
        <div className="flex min-h-[60px] sm:min-h-[72px] items-center justify-between rounded-full border border-white/10 bg-white/[0.04] px-2.5 sm:px-6 py-2 shadow-lg">
          <div className="flex items-center gap-0.5 sm:gap-2">
            <img src="/logo.png" alt="" draggable={false} className="mr-0.5 sm:mr-4 h-9 sm:h-14 w-auto object-contain" />
            {NAV.map((n) => {
              const Icon = n.icon;
              return (
                <span
                  key={n.label}
                  data-tour={n.id}
                  className={`${n.desktopOnly ? 'hidden lg:flex' : 'flex'} h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full ${n.active ? 'bg-white/10 text-white' : 'text-white/70'}`}
                >
                  <Icon className="h-[17px] w-[17px] sm:h-[18px] sm:w-[18px]" />
                </span>
              );
            })}
          </div>
          <div className="flex items-center gap-0.5 sm:gap-4">
            <span className="hidden sm:flex h-10 w-10 items-center justify-center text-white/60"><Bell className="h-[21px] w-[21px]" /></span>
            <span data-tour="messagerie" className="relative flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center text-white/60">
              <ChatCircle className="h-5 w-5 sm:h-[22px] sm:w-[22px]" />
              <span className="absolute right-1 top-1 h-2 w-2 rounded-full bg-red-500 shadow-[0_0_10px_rgba(239,68,68,0.8)]" />
            </span>
            <span className="flex h-8 w-8 sm:h-10 sm:w-10 items-center justify-center rounded-full bg-gradient-to-br from-[#5955e8] to-[#a5a2ff] text-sm font-semibold">
              {firstName.slice(0, 1).toUpperCase()}
            </span>
          </div>
        </div>
      </nav>

      {/* le tableau de bord */}
      <main className="absolute inset-x-0 top-[84px] sm:top-[128px] mx-auto w-full max-w-6xl px-4 sm:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-[0.3em] text-white/40">Tableau de bord</p>
            <h2 className="mt-1.5 font-['Unbounded'] text-xl sm:text-3xl font-semibold">Bonjour {firstName}</h2>
          </div>
          <span data-tour="annonce" className="inline-flex items-center gap-2 rounded-full bg-[#5955e8] px-4 py-2 sm:px-5 sm:py-2.5 text-sm font-semibold shadow-[0_10px_30px_rgba(89,85,232,0.4)]">
            <Plus className="h-4 w-4" weight="bold" /> Mes annonces
          </span>
        </div>

        <div className="mt-4 sm:mt-7 flex items-center gap-1.5 sm:gap-2 text-sm">
          <span data-tour="suggestions" className="inline-flex items-center gap-2 rounded-full bg-white px-3.5 py-1.5 sm:px-4 sm:py-2 font-medium text-black">
            Suggestions <span className="rounded-full bg-[#34d399] px-1.5 text-[11px] font-semibold text-black">6</span>
          </span>
          <span className="rounded-full bg-white/[0.06] px-3.5 py-1.5 sm:px-4 sm:py-2 text-white/70">Favoris</span>
          <span className="rounded-full bg-white/[0.06] px-3.5 py-1.5 sm:px-4 sm:py-2 text-white/70">Récents</span>
        </div>

        <div className="mt-4 sm:mt-6 grid grid-cols-2 gap-3 sm:gap-5 md:grid-cols-3">
          {LISTINGS.map((l, i) => (
            <article key={l.name} className={`${i === 2 ? 'hidden md:block' : ''} overflow-hidden rounded-2xl sm:rounded-3xl border border-white/10 bg-white/[0.04]`}>
              <div className="relative h-20 sm:h-36" style={{ background: `linear-gradient(135deg, ${l.tone}33, transparent 70%)` }}>
                <img src={l.img} alt="" draggable={false} className="absolute inset-0 m-auto h-[80%] w-auto object-contain" />
                <span className="absolute right-2 top-2 flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white/80"><Heart className="h-3.5 w-3.5" /></span>
              </div>
              <div className="p-2.5 sm:p-4">
                <p className="truncate text-[13px] sm:text-[15px] font-semibold">{l.name}</p>
                <p className="mt-0.5 flex items-center gap-1 text-[11px] sm:text-xs text-white/50"><MapPin className="h-3 w-3" /> {l.place}</p>
                <div className="mt-2 sm:mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-sm sm:text-base font-semibold">{l.price}</span>
                  <span className="hidden sm:inline text-xs text-white/45">CA {l.ca}</span>
                </div>
                <div className="mt-2 sm:mt-3 flex flex-wrap gap-1.5">
                  <span data-tour={i === 0 ? 'confidentialite' : undefined} className="inline-flex items-center gap-1 rounded-full bg-[#f5b400]/15 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium text-[#fcd34d]">
                    <Lock className="h-3 w-3" /> Data Room
                  </span>
                  <span data-tour={i === 0 ? 'financement' : undefined} className="inline-flex items-center gap-1 rounded-full bg-[#34d399]/15 px-2 py-0.5 text-[10px] sm:text-[11px] font-medium text-[#6ee7b7]">
                    <Coins className="h-3 w-3" /> 1 870 €/mois
                  </span>
                </div>
              </div>
            </article>
          ))}
        </div>
      </main>

      {/* le bouton de Globi, en bas à gauche, là où vit l'assistant */}
      <span
        data-tour="parcours"
        className="absolute bottom-4 left-4 sm:bottom-6 sm:left-6 flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center overflow-hidden rounded-full border border-white/15 bg-[#5955e8]/25 shadow-[0_10px_30px_rgba(89,85,232,0.45)]"
      >
        <img src="/mascot/globi-bonjour.png" alt="" draggable={false} className="h-full w-full origin-top scale-[1.9] object-contain" />
      </span>
    </div>
  );
}
