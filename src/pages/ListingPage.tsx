"use client";

// La page d'une annonce : /annonce/:id. Légère (pas de carte 3D), elle porte
// l'adresse à partager et s'ouvre depuis la marketplace, le tableau de bord et
// les liens reçus. Son contenu est celui de la fiche de la carte
// (src/components/listing/ListingDetails.tsx) ; la carte reste à un clic.

import { applyPageMeta } from '@/lib/seo';
import { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Navbar } from '@/components/Navbar';
import { SolarSystem } from '@/components/SolarSystem';
import { ChatPanel } from '@/components/ChatPanel';
import { ListingForm } from '@/components/ListingForm';
import { ListingDetails } from '@/components/listing/ListingDetails';
import { useListingFavorite } from '@/components/listing/useListingFavorite';
import { UnlockCelebration } from '@/components/listing/UnlockCelebration';
import { useAuth } from '@/components/AuthProvider';
import { fetchListing } from '@/hooks/use-listings';
import { listingOnMapPath, listingUrl } from '@/lib/listingLinks';
import { Globe, Share } from '@/components/icons';
import { showSuccess, showError } from '@/utils/toast';
import type { Listing } from '@/types/domain';

const iconBtn = 'p-3 rounded-full border bg-white/5 border-white/10 text-white/70 hover:text-white hover:bg-white/10 transition-all shadow-sm flex items-center justify-center outline-none focus-visible:ring-2 focus-visible:ring-white/60';

export default function ListingPage() {
  const { id = '' } = useParams<{ id: string }>();
  const { user, loading: authLoading } = useAuth();
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  // Déjà dans la liste de la marketplace ? On l'affiche tout de suite, la
  // lecture directe confirme (et suffit pour une annonce en pause du propriétaire).
  const cached = useMemo(
    () => (queryClient.getQueryData<Listing[]>(['listings']) || []).find((l) => l.id === id),
    [queryClient, id],
  );
  const { data: listing, isFetched, refetch } = useQuery({
    queryKey: ['listing', id, user?.id ?? 'anon'],
    queryFn: () => fetchListing(id),
    enabled: !!id && !authLoading,
    placeholderData: cached,
    staleTime: 1000 * 60,
  });

  // Retour de paiement (déblocage) : animation du cadenas, puis les chiffres
  // désormais visibles. Lien d'un e-mail vers les documents : la Data Room.
  const [celebrate, setCelebrate] = useState(false);
  const [openDataRoom, setOpenDataRoom] = useState(false);
  useEffect(() => {
    const wantsCelebrate = searchParams.get('celebrate') === '1';
    const wantsDocuments = searchParams.get('section') === 'documents';
    if (!wantsCelebrate && !wantsDocuments) return;
    if (wantsDocuments) {
      if (authLoading) return;
      if (!user) { navigate('/login', { state: { from: location }, replace: true }); return; }
      setOpenDataRoom(true);
    }
    if (wantsCelebrate) {
      setCelebrate(true);
      void refetch();
      queryClient.invalidateQueries({ queryKey: ['listings'] });
    }
    const rest = new URLSearchParams(searchParams);
    ['celebrate', 'section', 'session_id', 'success'].forEach((k) => rest.delete(k));
    setSearchParams(rest, { replace: true });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, authLoading, user]);

  // Introuvable (retirée, en pause, adresse fausse) : l'écran prévu pour ce cas.
  useEffect(() => {
    if (isFetched && !listing) navigate('/annonce-introuvable', { replace: true });
  }, [isFetched, listing, navigate]);

  // Titre de l'onglet : le nom de l'entreprise et son métier.
  useEffect(() => {
    if (!listing) return;
    const previous = document.title;
    const sector = t(`industry.${listing.industry}`, { defaultValue: listing.industry || '' }) as string;
    // Titre, adresse canonique et aperçu de partage (la fonction Cloudflare fait de même pour les robots).
    applyPageMeta({
      title: [listing.name, sector, 'Globly'].filter(Boolean).join(' · '),
      description: [sector, listing.city].filter(Boolean).join(' · ') || undefined,
      path: `/annonce/${listing.id}`,
      index: listing.status !== 'inactive',
      image: listing.image_urls?.[0],
    });
    return () => { document.title = previous; };
  }, [listing, t, i18n.language]);

  const favorite = useListingFavorite(listing?.id, false);
  const [chatOpen, setChatOpen] = useState(false);
  const [editing, setEditing] = useState(false);

  const share = async () => {
    if (!listing) return;
    const url = listingUrl(listing.id);
    try {
      if (navigator.share) {
        await navigator.share({ title: listing.name, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      showSuccess(t('listing.link_copied', 'Lien de l\'annonce copié.'));
    } catch (e) {
      // partage annulé par le membre : rien à dire
      if ((e as Error)?.name === 'AbortError') return;
      showError(t('listing.link_copy_error', 'Le lien n\'a pas pu être copié.'));
    }
  };

  return (
    <div className="min-h-screen bg-transparent text-white selection:bg-primary/30 relative flex flex-col">
      <SolarSystem />
      <Navbar />

      <main className="relative z-10 flex-1 w-full max-w-[1040px] mx-auto px-3 sm:px-6 pt-[calc(var(--nav-clearance)+1.5rem)] pb-24">
        {!listing ? (
          // le temps de la lecture : la silhouette de la fiche
          <div aria-busy="true" className="liquid-glass-heavy rounded-[2rem] sm:rounded-[2.5rem] p-6 sm:p-12 animate-pulse space-y-6">
            <div className="h-4 w-32 bg-white/10 rounded-full" />
            <div className="h-10 w-2/3 bg-white/10 rounded-full" />
            <div className="h-4 w-1/2 bg-white/5 rounded-full" />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 pt-6">
              <div className="h-16 bg-white/5 rounded-2xl" />
              <div className="h-16 bg-white/5 rounded-2xl" />
              <div className="h-16 bg-white/5 rounded-2xl" />
            </div>
            <div className="h-40 bg-white/5 rounded-2xl" />
          </div>
        ) : (
          <article className="lisible relative liquid-glass-heavy rounded-[2rem] sm:rounded-[2.5rem] overflow-hidden shadow-2xl">
            <UnlockCelebration play={celebrate} listingId={listing.id} />
            <ListingDetails
              listing={listing}
              user={user}
              layout="page"
              favorite={favorite}
              openDataRoom={openDataRoom}
              onContact={() => setChatOpen(true)}
              onEdit={() => setEditing(true)}
              headerExtra={
                <>
                  <button type="button" onClick={share} className={iconBtn}
                    aria-label={t('listing.share', 'Partager l\'annonce') as string} title={t('listing.share', 'Partager l\'annonce') as string}>
                    <Share size={18} />
                  </button>
                  <Link to={listingOnMapPath(listing.id)} className={`${iconBtn} gap-2 px-4`}
                    aria-label={t('listing.see_on_map', 'Voir sur la carte') as string}>
                    <Globe size={18} /> <span className="text-sm hidden sm:inline">{t('listing.see_on_map', 'Voir sur la carte')}</span>
                  </Link>
                </>
              }
            />
          </article>
        )}
      </main>

      {listing && (
        <ChatPanel
          key={listing.id}
          isOpen={chatOpen}
          onClose={() => setChatOpen(false)}
          listing={listing}
          user={user}
        />
      )}
      {listing && user && listing.owner_id === user.id && (
        <ListingForm
          isOpen={editing}
          onClose={() => setEditing(false)}
          onSuccess={() => { void refetch(); queryClient.invalidateQueries({ queryKey: ['listings'] }); }}
          listingToEdit={listing}
        />
      )}
    </div>
  );
}
