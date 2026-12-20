"use client";

// Signaler un membre, un message reçu ou un projet à l'équipe Globly.
// (Les annonces ont leur propre fenêtre dans BusinessModal, sur la même table.)
// La base complète et vérifie le signalement (supabase/migrations_revue/12_signalements.sql) :
// signalant, personne visée, copie du message ; 10 signalements par jour au plus.

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/components/AuthProvider";
import { showError, showSuccess } from "@/utils/toast";
import { Flag, Loader2 } from "@/components/icons";

export type ReportTarget =
  | { type: "profile"; userId: string }
  | { type: "message"; messageId: string }
  | { type: "project"; projectId: string };

const MAX = 2000;

export function ReportDialog({ target, open, onClose }: { target: ReportTarget; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const areaRef = useRef<HTMLTextAreaElement>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;

  // à l'ouverture seulement : texte vide, curseur dans la zone, Échap pour fermer
  useEffect(() => {
    if (!open) return;
    setText("");
    const timer = window.setTimeout(() => areaRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", onKey); };
  }, [open]);

  const title = target.type === "profile" ? t("report.title_profile") : target.type === "message" ? t("report.title_message") : t("report.title_project");

  const send = async () => {
    const content = text.trim();
    if (!user || !content || busy) return;
    setBusy(true);
    const row = {
      reporter_id: user.id,
      target_type: target.type,
      content,
      ...(target.type === "profile" ? { reported_user_id: target.userId } : {}),
      ...(target.type === "message" ? { message_id: target.messageId } : {}),
      ...(target.type === "project" ? { project_id: target.projectId } : {}),
    };
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const { error } = await supabase.from("reports").insert(row as any);
    setBusy(false);
    if (error) {
      showError(error.hint === "rate_limited" ? t("report.limit") : t("report.error"));
      return;
    }
    showSuccess(t("report.sent"));
    onClose();
  };

  if (typeof document === "undefined") return null;
  // rendu dans <body> : au-dessus des fenêtres (projet, messagerie) qui l'ouvrent
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}
        >
          <motion.div
            role="dialog" aria-modal="true" aria-labelledby="report-dialog-title"
            className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] bg-[#232229] border border-white/10 p-5 sm:p-7 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)] text-white"
            initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="report-dialog-title" className="flex items-center gap-2 text-xl font-medium">
              <Flag className="w-5 h-5 text-[#fca5a5]" /> {title}
            </h2>
            <p className="text-sm text-white/65 font-light leading-relaxed mt-2">{t("report.desc")}</p>
            <textarea
              ref={areaRef} value={text} maxLength={MAX} rows={5}
              onChange={(e) => setText(e.target.value)}
              placeholder={t("report.placeholder") as string}
              aria-label={title}
              className="mt-4 w-full bg-white/5 border border-white/15 rounded-2xl px-4 py-3 text-white text-base placeholder-white/30 outline-none focus:border-primary resize-y"
            />
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-5">
              <button type="button" onClick={onClose}
                className="min-h-[48px] px-5 rounded-full border border-white/15 bg-white/[0.06] hover:bg-white/10 text-sm font-medium outline-none focus-visible:ring-2 focus-visible:ring-white/50">
                {t("report.cancel")}
              </button>
              <button type="button" onClick={send} disabled={!text.trim() || busy}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full bg-primary hover:bg-primary/90 text-white text-sm font-medium disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-white/50">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} {t("report.send")}
              </button>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

/** Petit bouton « Signaler » qui ouvre la fenêtre. */
export function ReportButton({ target, className = "", compact = false }: { target: ReportTarget; className?: string; compact?: boolean }) {
  const { t } = useTranslation();
  const { user } = useAuth();
  const [open, setOpen] = useState(false);
  if (!user) return null;
  return (
    <>
      <button type="button" onClick={() => setOpen(true)} title={t("report.action") as string} aria-label={t("report.action") as string}
        className={className || "inline-flex items-center gap-2 min-h-[44px] px-4 rounded-full border border-white/15 bg-white/[0.04] hover:bg-white/10 text-sm text-white/75 outline-none focus-visible:ring-2 focus-visible:ring-white/50"}>
        <Flag className="w-4 h-4 shrink-0" /> {!compact && t("report.action")}
      </button>
      <ReportDialog target={target} open={open} onClose={() => setOpen(false)} />
    </>
  );
}
