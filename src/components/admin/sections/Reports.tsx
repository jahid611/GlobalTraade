"use client";

import React, { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { ArrowSquareOut, ArrowCounterClockwise, Archive, Check, Prohibit, Storefront, UserCircle, ChatCircle, RocketLaunch } from "@/components/icons/ph";
import { supabase } from "@/integrations/supabase/client";
import { showError, showSuccess } from "@/utils/toast";
import { Card, Empty, ErrorBox, Loading, Pill, SearchBox, SectionHeader, TONE, btn, fmtDateTime, type ToneName } from "../ui";
import { Avatar, FilterTabs, MemberLink, Quote, errorText, mustWrite, toneBtn, useProfiles, useRefresh } from "./_moderation";

// Un signalement n'est jamais supprimé : on le classe, puis on l'archive.
// Il vise une annonce, un membre, un message reçu ou un projet
// (supabase/migrations_revue/12_signalements.sql).
type ReportStatus = "pending" | "resolved" | "dismissed" | "archived";
type ReportFilter = ReportStatus | "all";
type TargetType = "listing" | "profile" | "message" | "project";

interface ReportRow {
  id: string;
  reporter_id: string | null;
  listing_id: string | null;
  target_type?: TargetType | null;
  reported_user_id?: string | null;
  message_id?: string | null;
  project_id?: string | null;
  target_label?: string | null;
  target_excerpt?: string | null;
  content: string;
  status: ReportStatus | null;
  created_at: string;
  listings: { id: string; name: string | null } | null;
}

const STATUS: Record<ReportStatus, { label: string; tone: ToneName; done: string }> = {
  pending: { label: "À traiter", tone: "amber", done: "Signalement remis en attente" },
  resolved: { label: "Résolu", tone: "green", done: "Signalement marqué comme résolu" },
  dismissed: { label: "Classé sans suite", tone: "grey", done: "Signalement classé sans suite" },
  archived: { label: "Archivé", tone: "grey", done: "Signalement archivé" },
};
const ORDER: Record<ReportStatus, number> = { pending: 0, resolved: 1, dismissed: 2, archived: 3 };

const TARGET: Record<TargetType, { label: string; Icon: React.ElementType; missing: string }> = {
  listing: { label: "Annonce signalée", Icon: Storefront, missing: "Annonce supprimée ou sans nom" },
  profile: { label: "Membre signalé", Icon: UserCircle, missing: "Compte supprimé" },
  message: { label: "Message signalé", Icon: ChatCircle, missing: "Expéditeur inconnu" },
  project: { label: "Projet signalé", Icon: RocketLaunch, missing: "Projet supprimé ou sans titre" },
};

export default function Reports() {
  const [filter, setFilter] = useState<ReportFilter>("pending");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState<string | null>(null);
  const refresh = useRefresh("reports");

  const { data, isLoading, error } = useQuery({
    queryKey: ["admin", "reports"],
    queryFn: async () => {
      const { data, error } = await supabase.from("reports").select("*, listings(id, name)").order("created_at", { ascending: false });
      if (error) throw new Error(error.message);
      return (data || []).map((r: any) => ({ ...r, status: r.status || "pending" })) as ReportRow[];
    },
  });
  const profiles = useProfiles((data || []).flatMap((r) => [r.reporter_id, r.reported_user_id]).filter((x): x is string => !!x));

  const counts = useMemo(() => {
    const c = { pending: 0, resolved: 0, dismissed: 0, archived: 0 };
    (data || []).forEach((r) => { c[r.status as ReportStatus] += 1; });
    return c;
  }, [data]);

  const rows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return (data || [])
      // « Tous » n'affiche pas les archives : elles ont leur propre onglet
      .filter((r) => (filter === "all" ? r.status !== "archived" : r.status === filter))
      .filter((r) => !q || [r.content, r.listings?.name, r.target_label, r.target_excerpt, r.reporter_id ? profiles.get(r.reporter_id)?.full_name : null].some((v) => v?.toLowerCase().includes(q)))
      .sort((a, b) => ORDER[a.status as ReportStatus] - ORDER[b.status as ReportStatus]);
  }, [data, filter, search, profiles]);

  const setStatus = async (r: ReportRow, status: ReportStatus) => {
    setBusy(r.id);
    try {
      await mustWrite(supabase.from("reports").update({ status }).eq("id", r.id).select("id"));
      showSuccess(STATUS[status].done);
      refresh();
    } catch (e) {
      showError(errorText(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <SectionHeader
        title="Signalements"
        description="Les annonces, membres, messages et projets signalés par les membres. Lisez le signalement, ouvrez la cible, puis décidez : résolu (vous avez agi) ou classé sans suite (rien à reprocher). Rien n'est supprimé : archivez ce qui est traité pour garder une trace."
      />

      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3 mb-5">
        <FilterTabs label="Filtrer les signalements" value={filter} onChange={(f) => setFilter(f as typeof filter)}
          options={[
            { id: "pending", label: "À traiter", count: counts.pending },
            { id: "resolved", label: "Résolus", count: counts.resolved },
            { id: "dismissed", label: "Classés sans suite", count: counts.dismissed },
            { id: "archived", label: "Archives", count: counts.archived },
            { id: "all", label: "Tous", count: (data?.length ?? 0) - counts.archived },
          ]} />
        <SearchBox value={search} onChange={setSearch} placeholder="Rechercher dans les signalements" />
      </div>

      {isLoading ? <Loading /> : error ? <ErrorBox error={error} /> : rows.length === 0 ? (
        <Empty
          title={search ? "Aucun signalement ne correspond à cette recherche" : filter === "pending" ? "Aucun signalement à traiter" : "Aucun signalement dans cette catégorie"}
          hint={!search && filter === "pending" ? "Quand un membre signalera une annonce, un membre, un message ou un projet, il apparaîtra ici." : undefined}
        />
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {rows.map((r) => {
            const reporter = r.reporter_id ? profiles.get(r.reporter_id) : undefined;
            const type: TargetType = (r.target_type as TargetType) || "listing";
            const target = TARGET[type] || TARGET.listing;
            const reported = r.reported_user_id ? profiles.get(r.reported_user_id) : undefined;
            const listingId = r.listings?.id || r.listing_id;
            const targetUrl = type === "listing" && listingId ? `/app?focus=${listingId}`
              : type === "project" && r.project_id ? `/projects?focus=${r.project_id}`
              : (type === "profile" || type === "message") && r.reported_user_id ? `/profile/${r.reported_user_id}` : null;
            const status = r.status as ReportStatus;
            const working = busy === r.id;
            return (
              <Card key={r.id} className="p-4 sm:p-5 flex flex-col gap-4">
                <div className="flex items-start gap-3">
                  <Avatar name={reporter?.full_name} url={reporter?.avatar_url} />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13px] text-white/55">Signalé par</p>
                    {r.reporter_id
                      ? <MemberLink id={r.reporter_id} name={reporter?.full_name} className="text-[15px] font-medium text-white max-w-full" />
                      : <p className="text-[15px] font-medium text-white/70">Compte supprimé</p>}
                    <p className="text-[13px] text-white/55 mt-0.5">{fmtDateTime(r.created_at)}</p>
                  </div>
                  <Pill tone={STATUS[status].tone}>{STATUS[status].label}</Pill>
                </div>

                <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3 sm:p-4">
                  <p className="flex items-center gap-1.5 text-[13px] text-white/55"><target.Icon size={15} /> {target.label}</p>
                  <p className="text-[15px] font-medium text-white break-words mt-0.5">{r.listings?.name || r.target_label || target.missing}</p>
                  {r.reported_user_id && type !== "profile" && (
                    <p className="text-[13px] text-white/60 mt-1">Membre concerné : <MemberLink id={r.reported_user_id} name={reported?.full_name} className="text-[13px] text-white/85" /></p>
                  )}
                  {r.target_excerpt && <Quote label="Texte du message signalé">{r.target_excerpt}</Quote>}
                  <div className="flex flex-wrap gap-2 mt-3">
                    {targetUrl && (
                      <a href={targetUrl} target="_blank" rel="noopener noreferrer" className={`${btn} flex-1 sm:flex-none`}>
                        <ArrowSquareOut size={18} /> Voir sur le site
                      </a>
                    )}
                    {type === "listing" && (
                      <Link to="/admin?section=listings" className={`${btn} flex-1 sm:flex-none`}>
                        <Storefront size={18} /> Agir sur l'annonce
                      </Link>
                    )}
                    {type === "project" && (
                      <Link to="/admin?section=projects" className={`${btn} flex-1 sm:flex-none`}>
                        <RocketLaunch size={18} /> Agir sur le projet
                      </Link>
                    )}
                    {(type === "profile" || type === "message") && r.reported_user_id && (
                      <Link to="/admin?section=members" className={`${btn} flex-1 sm:flex-none`}>
                        <UserCircle size={18} /> Agir sur le membre
                      </Link>
                    )}
                  </div>
                </div>

                <Quote label="Ce que dit le signalement" tone={status === "pending" ? "red" : undefined}>{r.content}</Quote>

                <div className="flex flex-col sm:flex-row sm:flex-wrap gap-2 pt-4 border-t border-white/10 mt-auto">
                  {status !== "resolved" && (
                    <button type="button" disabled={working} onClick={() => setStatus(r, "resolved")} className={`${toneBtn} flex-1`} style={TONE.green}>
                      <Check size={18} weight="bold" /> Marquer résolu
                    </button>
                  )}
                  {status !== "dismissed" && (
                    <button type="button" disabled={working} onClick={() => setStatus(r, "dismissed")} className={`${btn} flex-1`}>
                      <Prohibit size={18} /> Classer sans suite
                    </button>
                  )}
                  {status !== "pending" && (
                    <button type="button" disabled={working} onClick={() => setStatus(r, "pending")} className={`${btn} flex-1`}>
                      <ArrowCounterClockwise size={18} /> Remettre à traiter
                    </button>
                  )}
                  {status !== "pending" && status !== "archived" && (
                    <button type="button" disabled={working} onClick={() => setStatus(r, "archived")} className={`${btn} flex-1`}>
                      <Archive size={18} /> Archiver
                    </button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

    </div>
  );
}
