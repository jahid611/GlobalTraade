import { useTranslation } from 'react-i18next';
import { Handshake, CheckCircle } from '@/components/icons/ph';
import type { Listing } from '@/types/domain';

// Couleurs en inline : tailwind.config.ts remappe emerald / amber sur des violets.
const STYLE = {
  under_offer: { background: 'rgba(120,53,15,0.82)', color: '#fde68a', borderColor: 'rgba(245,158,11,0.6)' },
  sold: { background: 'rgba(17,17,22,0.85)', color: '#f4f4f5', borderColor: 'rgba(255,255,255,0.35)' },
} as const;

/** Une vente engagée (« sous offre ») ou conclue (« vendue ») : l'annonce reste visible avec ce bandeau. */
export const isUnderOffer = (l: Pick<Listing, 'status'> | null | undefined) => l?.status === 'under_offer';
export const isSold = (l: Pick<Listing, 'status'> | null | undefined) => l?.status === 'sold';

/** Pastille « Sous offre » / « Vendue » ; rien pour une annonce simplement en vente. */
export function ListingStatusBadge({ listing, className = '' }: { listing: Pick<Listing, 'status'>; className?: string }) {
  const { t } = useTranslation();
  if (!isUnderOffer(listing) && !isSold(listing)) return null;
  const sold = isSold(listing);
  return (
    <span
      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold border backdrop-blur-md ${className}`}
      style={sold ? STYLE.sold : STYLE.under_offer}
    >
      {sold ? <CheckCircle className="w-3 h-3" weight="fill" /> : <Handshake className="w-3 h-3" />}
      {sold ? t('listing.status_sold', 'Vendue') : t('listing.status_under_offer', 'Sous offre')}
    </span>
  );
}
