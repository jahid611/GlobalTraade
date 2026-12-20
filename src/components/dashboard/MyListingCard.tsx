"use client";
import React from "react";
import { PencilSimple, Trash, RocketLaunch, DownloadSimple, CheckCircle, ClockCounterClockwise, Pause, Crown, Eye, ChatTeardrop, Handshake, Tag } from "@/components/icons/ph";
import { Dropdown } from "@/components/PickerKit";
import type { SaleStatus } from "@/services/listingService";
import { useTranslation } from "react-i18next";
import { BusinessCard } from "@/components/BusinessCard";
import { CountUp } from "@/components/CountUp";
import { BOOST_PRICE } from "@/services/planService";
import { formatMoney } from "@/lib/markets";
import type { Listing } from "@/types/domain";

// Vraies couleurs en inline (tailwind.config.ts remappe emerald/amber/red sur des violets).
const STATUS = {
  active: { color: "#6ee7b7", background: "rgba(16,185,129,0.15)", borderColor: "rgba(16,185,129,0.38)" },
  pending_renewal: { color: "#fcd34d", background: "rgba(245,158,11,0.15)", borderColor: "rgba(245,158,11,0.38)" },
  inactive: { color: "rgba(255,255,255,0.75)", background: "rgba(255,255,255,0.08)", borderColor: "rgba(255,255,255,0.25)" },
  under_offer: { color: "#fde68a", background: "rgba(245,158,11,0.15)", borderColor: "rgba(245,158,11,0.45)" },
  sold: { color: "#f4f4f5", background: "rgba(255,255,255,0.12)", borderColor: "rgba(255,255,255,0.4)" },
} as const;
type CardStatus = keyof typeof STATUS;

/**
 * L'état de l'annonce. En vente ou sous offre : le vendeur le change ici
 * (en vente / sous offre / vendue) au lieu de supprimer son annonce. À
 * confirmer, en pause ou vendue : une simple pastille (les actions sont
 * dans « À faire maintenant », une vente conclue est définitive).
 */
function StatusControl({ status, onSaleStatus }: { status: CardStatus; onSaleStatus?: (s: SaleStatus) => void }) {
  const { t } = useTranslation();
  const label = {
    active: t("dashboard.status_online", "En ligne"),
    pending_renewal: t("lifecycle.status_pending", "À confirmer"),
    inactive: t("lifecycle.status_paused", "En pause"),
    under_offer: t("listing.status_under_offer", "Sous offre"),
    sold: t("listing.status_sold", "Vendue"),
  }[status];
  const Icon = { active: CheckCircle, pending_renewal: ClockCounterClockwise, inactive: Pause, under_offer: Handshake, sold: Tag }[status];

  if (onSaleStatus && (status === "active" || status === "under_offer")) {
    return (
      <span className="inline-flex rounded-full border" style={STATUS[status]} title={t("dashboard.status_change", "Changer l'état de la vente") as string}>
      <Dropdown
        value={status}
        onChange={(v) => { if (v !== status) onSaleStatus(v as SaleStatus); }}
        options={[
          { value: "active", label: t("dashboard.status_online", "En ligne"), icon: <CheckCircle size={16} weight="fill" style={{ color: STATUS.active.color }} /> },
          { value: "under_offer", label: t("listing.status_under_offer", "Sous offre"), icon: <Handshake size={16} style={{ color: STATUS.under_offer.color }} /> },
          { value: "sold", label: t("dashboard.mark_sold", "Vendue (vente conclue)"), icon: <Tag size={16} /> },
        ]}
        buttonClassName="inline-flex items-center gap-1.5 min-h-[36px] pl-3 pr-2.5 rounded-full text-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-white/60"
      />
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full border text-xs font-semibold" style={STATUS[status]}>
      <Icon size={14} weight={status === "active" ? "fill" : undefined} />{label}
    </span>
  );
}

const actionBtn =
  "inline-flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-full liquid-btn text-[13px] font-medium text-white/90 leading-tight outline-none focus-visible:ring-2 focus-visible:ring-white/60";

// Action secondaire sur téléphone : icône au-dessus, nom dessous, sans cadre.
const miniBtn =
  "flex-1 min-w-0 flex flex-col items-center justify-center gap-1 min-h-[56px] px-1 rounded-xl text-xs font-medium text-white/85 text-center leading-tight hover:bg-white/5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60";

/** Les chiffres d'une annonce : vues, contacts, accords de confidentialité signés. */
export interface ListingStatsValues {
  views: number;
  contacts: number;
  ndas: number;
  /** false : les chiffres attendent à zéro ; true : ils défilent jusqu'à leur valeur */
  counting: boolean;
}

function ListingStats({ stats }: { stats: ListingStatsValues }) {
  const { t } = useTranslation();
  const items = [
    { key: "views", Icon: Eye, value: stats.views, label: t("dashboard.stat_views", "vues") },
    { key: "contacts", Icon: ChatTeardrop, value: stats.contacts, label: t("dashboard.stat_contacts", "contacts") },
    { key: "ndas", Icon: Handshake, value: stats.ndas, label: t("dashboard.stat_ndas", "accords signés") },
  ];
  return (
    <ul data-tour="annonce-stats" className="grid grid-cols-3 gap-2 mb-3">
      {items.map(({ key, Icon, value, label }, i) => (
        <li key={key} className="rounded-xl bg-white/[0.05] border border-white/10 px-2 py-2.5 text-center min-w-0">
          <Icon size={16} className="mx-auto text-[#a5b4fc]" />
          <p className="mt-1 text-xl font-medium text-white leading-none tabular-nums">
            <CountUp value={stats.counting ? value : 0} duration={1.4} delay={i * 0.25} />
          </p>
          <p className="text-[11.5px] text-white/60 mt-1 leading-tight truncate">{label}</p>
        </li>
      ))}
    </ul>
  );
}

// Une de mes annonces : la carte habituelle, et dessous ses boutons écrits en
// toutes lettres (plus d'icônes muettes posées sur la photo).
export function MyListingCard({
  listing, onOpen, onEdit, onDelete, onBoost, onDownloadPdf, onSaleStatus, stats, demo,
}: {
  listing: Listing;
  onOpen: () => void;
  onEdit: () => void;
  onDelete: () => void;
  /** Absent quand l'annonce est déjà mise en avant. */
  onBoost?: () => void;
  /** Absent pour la formule gratuite. */
  onDownloadPdf?: () => void;
  /** Changer l'état de la vente (en vente, sous offre, vendue). */
  onSaleStatus?: (status: SaleStatus) => void;
  /** Visite de bienvenue : les chiffres de l'annonce, au-dessus de ses boutons. */
  stats?: ListingStatsValues;
  /** Visite de bienvenue : annonce fictive, carte sans requête (voir BusinessCard). */
  demo?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const status: CardStatus = listing.status && listing.status in STATUS ? (listing.status as CardStatus) : "active";
  const sold = status === "sold";

  return (
    <div className="flex flex-col gap-0 sm:gap-2 min-w-0">
      <div className="flex-1 min-w-0">
        <BusinessCard listing={listing} onClick={onOpen} demo={demo ? { owner: true, tour: "annonce-carte" } : undefined} />
      </div>

      {/* Téléphone : un seul bloc soudé sous la carte. L'état, le bouton principal
          (Modifier) bien visible, puis les actions secondaires en petit. */}
      <div className="sm:hidden -mt-5 pt-7 pb-3 px-3 rounded-b-3xl border border-t-0 border-white/10" style={{ background: "#1f1e25" }}>
        {stats && <ListingStats stats={stats} />}
        <div className="flex items-center justify-between gap-2 mb-3 px-1">
          <span className="text-[13px] text-white/60">{t("dashboard.listing_status", "État de l'annonce")}</span>
          <StatusControl status={status} onSaleStatus={demo ? undefined : onSaleStatus} />
        </div>
        <button onClick={onEdit} className="w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-2xl text-[15px] font-semibold text-white outline-none focus-visible:ring-2 focus-visible:ring-white/60" style={{ background: "#5955e8" }}>
          <PencilSimple size={18} weight="bold" /> {t("dashboard.edit_listing", "Modifier l'annonce")}
        </button>
        <div className="flex items-stretch justify-between gap-1 mt-2">
          {/* vente conclue : plus rien à mettre en avant */}
          {sold ? null : onBoost ? (
            <button onClick={onBoost} className={miniBtn}>
              <RocketLaunch size={20} style={{ color: "#fcd34d" }} />
              <span>{t("dashboard.boost_short", { price: BOOST_PRICE, defaultValue: "Mettre en avant · {{price}} €" })}</span>
            </button>
          ) : (
            <span className={miniBtn} style={{ color: "#c7d2fe" }}>
              <Crown size={20} weight="fill" />
              <span>{t("dashboard.boosted_short", "En avant")}</span>
            </span>
          )}
          {onDownloadPdf && (
            <button onClick={onDownloadPdf} className={miniBtn}>
              <DownloadSimple size={20} />
              <span>{t("dashboard.pdf_short", "PDF")}</span>
            </button>
          )}
          <button onClick={onDelete} className={miniBtn} style={{ color: "#fca5a5" }}>
            <Trash size={20} />
            <span>{t("dash.remove", "Supprimer")}</span>
          </button>
        </div>
      </div>

      {/* Tablette et ordinateur : inchangé */}
      <div className="hidden sm:block rounded-2xl bg-[#232229]/95 border border-white/10 p-3">
        {stats && <ListingStats stats={stats} />}

        <div className="flex items-center justify-between gap-2 mb-3 px-1">
          <span className="text-[13px] text-white/60 font-light">{t("dashboard.listing_status", "État de l'annonce")}</span>
          <StatusControl status={status} onSaleStatus={demo ? undefined : onSaleStatus} />
        </div>

        <div className="grid grid-cols-2 gap-2">
          <button onClick={onEdit} className={actionBtn}>
            <PencilSimple size={18} className="shrink-0" /> {t("dash.edit", "Modifier")}
          </button>
          <button onClick={onDelete} className={actionBtn} style={{ color: "#fca5a5" }}>
            <Trash size={18} className="shrink-0" /> {t("dash.remove", "Supprimer")}
          </button>
          {/* vente conclue : plus rien à mettre en avant */}
          {sold ? null : onBoost ? (
            <button
              onClick={onBoost}
              title={t("boost.cta", "Mettre en avant - {{price}}", { price: formatMoney(BOOST_PRICE, i18n.language) }) as string}
              className={`${actionBtn} ${onDownloadPdf ? "" : "col-span-2"}`}
            >
              <RocketLaunch size={18} className="shrink-0 text-[#fcd34d]" />
              <span>{t("dashboard.boost", { price: BOOST_PRICE, defaultValue: "Mettre en avant ({{price}} €)" })}</span>
            </button>
          ) : (
            <span className={`inline-flex items-center justify-center gap-2 min-h-[44px] px-3 rounded-full text-[13px] font-medium leading-tight text-[#c7d2fe] bg-primary/15 border border-primary/30 ${onDownloadPdf ? "" : "col-span-2"}`}>
              <Crown size={18} weight="fill" className="shrink-0" /> {t("dashboard.boosted", "Déjà mise en avant")}
            </span>
          )}
          {onDownloadPdf && (
            <button
              onClick={onDownloadPdf}
              title={t("premium.download_pdf", "Télécharger la présentation PDF") as string}
              className={actionBtn}
            >
              <DownloadSimple size={18} className="shrink-0" />
              <span>{t("dashboard.pdf", "Présentation PDF")}</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
