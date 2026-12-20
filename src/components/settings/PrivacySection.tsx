"use client";

// Réglages > Mes données : export JSON de toutes ses données (RGPD art. 15 et
// 20) et suppression du compte en libre-service (art. 17), avec confirmation
// forte (l'adresse e-mail du compte est à retaper).
// Le travail est fait côté serveur : fonctions export-my-data et delete-account.

import React, { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion } from "framer-motion";
import { supabase } from "@/integrations/supabase/client";
import { markIntentionalSignOut } from "@/lib/sessionMemory";
import { showError, showSuccess } from "@/utils/toast";
import { Download, Loader2, ShieldCheck, Trash } from "@/components/icons";
import { SectionCard, inputCls, HINT, COLOR_BAD } from "./ui";

/** Code d'erreur renvoyé par une fonction serveur (corps JSON { error }). */
async function errorCode(err: unknown): Promise<string | null> {
  try {
    const detail = await (err as { context?: Response }).context?.json();
    return typeof detail?.error === "string" ? detail.error : null;
  } catch {
    return null;
  }
}

export function PrivacySection({ id, email }: { id: string; email: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [exporting, setExporting] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const matches = !!email && typed.trim().toLowerCase() === email.toLowerCase();

  useEffect(() => {
    if (!confirmOpen) return;
    setTyped("");
    const timer = window.setTimeout(() => inputRef.current?.focus(), 50);
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !deleting) setConfirmOpen(false); };
    window.addEventListener("keydown", onKey);
    return () => { window.clearTimeout(timer); window.removeEventListener("keydown", onKey); };
  }, [confirmOpen, deleting]);

  const exportData = async () => {
    if (exporting) return;
    setExporting(true);
    try {
      const { data, error } = await supabase.functions.invoke("export-my-data", { body: {} });
      if (error) {
        const code = await errorCode(error);
        showError(code === "rate_limited" ? t("acc.data_export_limit") : t("acc.data_export_error"));
        return;
      }
      const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `globly-mes-donnees-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 2000);
      showSuccess(t("acc.data_export_done"));
    } catch {
      showError(t("acc.data_export_error"));
    } finally {
      setExporting(false);
    }
  };

  const deleteAccount = async () => {
    if (!matches || deleting) return;
    setDeleting(true);
    try {
      const { error } = await supabase.functions.invoke("delete-account", { body: { confirmEmail: typed.trim() } });
      if (error) {
        const code = await errorCode(error);
        showError(
          code === "confirm_mismatch" ? t("acc.data_delete_mismatch")
            : code === "admin_account" ? t("acc.data_delete_admin")
            : code === "subscription_cancel_failed" ? t("acc.data_delete_billing")
            : t("acc.data_delete_error"),
        );
        setDeleting(false);
        return;
      }
      // le compte n'existe plus : on vide la session locale
      markIntentionalSignOut();
      try { localStorage.clear(); } catch { /* navigateur sans stockage */ }
      await supabase.auth.signOut().catch(() => undefined);
      showSuccess(t("acc.data_delete_done"));
      navigate("/", { replace: true });
    } catch {
      showError(t("acc.data_delete_error"));
      setDeleting(false);
    }
  };

  const btn = "inline-flex items-center justify-center gap-2 min-h-[48px] px-5 rounded-full text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/50 disabled:opacity-50 w-full sm:w-auto shrink-0";

  return (
    <SectionCard id={id} icon={ShieldCheck} title={t("acc.data_title")} description={t("acc.data_desc")}>
      <div className="flex flex-col gap-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl bg-white/[0.03] border border-white/10 px-4 sm:px-5 py-4">
          <p className={`${HINT} min-w-0`}>{t("acc.data_export_hint")}</p>
          <button type="button" onClick={exportData} disabled={exporting}
            className={`${btn} bg-white/[0.06] hover:bg-white/10 border border-white/15 text-white`}>
            {exporting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            {t("acc.data_export")}
          </button>
        </div>
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border px-4 sm:px-5 py-4"
          style={{ borderColor: `rgba(${COLOR_BAD.rgb},0.3)`, background: `rgba(${COLOR_BAD.rgb},0.05)` }}>
          <p className={`${HINT} min-w-0`}>{t("acc.data_delete_hint")}</p>
          <button type="button" onClick={() => setConfirmOpen(true)}
            className={`${btn} border hover:bg-white/10`} style={{ color: COLOR_BAD.text, borderColor: `rgba(${COLOR_BAD.rgb},0.45)` }}>
            <Trash className="w-4 h-4" /> {t("acc.data_delete")}
          </button>
        </div>
      </div>

      {typeof document !== "undefined" && createPortal(<AnimatePresence>
        {confirmOpen && (
          <motion.div
            className="fixed inset-0 z-[1100] flex items-end sm:items-center justify-center bg-black/70 backdrop-blur-sm p-0 sm:p-4"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            onClick={() => { if (!deleting) setConfirmOpen(false); }}
          >
            <motion.div
              role="alertdialog" aria-modal="true" aria-labelledby="delete-account-title" aria-describedby="delete-account-warning"
              className="w-full sm:max-w-lg max-h-[90dvh] overflow-y-auto rounded-t-[2rem] sm:rounded-[2rem] bg-[#232229] border border-white/10 p-5 sm:p-7 pb-[calc(env(safe-area-inset-bottom,0px)+1.25rem)]"
              initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
            >
              <h2 id="delete-account-title" className="text-xl font-medium text-white">{t("acc.data_delete_title")}</h2>
              <p id="delete-account-warning" className="text-sm text-white/70 font-light leading-relaxed mt-3">{t("acc.data_delete_warning")}</p>
              <label htmlFor="delete-account-email" className="block text-sm text-white mt-5 mb-2 break-words">
                {t("acc.data_delete_confirm_label", { email })}
              </label>
              <input
                id="delete-account-email" ref={inputRef} type="email" autoComplete="off" spellCheck={false}
                value={typed} onChange={(e) => setTyped(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") deleteAccount(); }}
                className={inputCls} placeholder={email}
              />
              <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2 mt-6">
                <button type="button" onClick={() => setConfirmOpen(false)} disabled={deleting}
                  className={`${btn} bg-white/[0.06] hover:bg-white/10 border border-white/15 text-white`}>
                  {t("acc.data_delete_cancel")}
                </button>
                <button type="button" onClick={deleteAccount} disabled={!matches || deleting}
                  className={`${btn} text-white`} style={{ background: `rgba(${COLOR_BAD.rgb},0.85)` }}>
                  {deleting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Trash className="w-4 h-4" />}
                  {t("acc.data_delete_confirm_button")}
                </button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
    </SectionCard>
  );
}
