"use client";

// Écran « Code de sécurité » : la session vient du seul mot de passe (niveau
// aal1) alors que le compte a une application d'authentification. On demande
// le code à 6 chiffres pour passer au niveau aal2.
// Utilisé par ProtectedRoute (toutes les pages privées) et par l'administration.

import React, { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { markIntentionalSignOut } from "@/lib/sessionMemory";
import { Loader2, ShieldCheck } from "@/components/icons";
import { Navbar } from "./Navbar";
import { SolarSystem } from "./SolarSystem";

export function MfaChallenge({ onVerified }: { onVerified: () => void }) {
  const { t } = useTranslation();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { inputRef.current?.focus(); }, []);

  const submit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    if (code.length !== 6 || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { data: factors, error: listError } = await supabase.auth.mfa.listFactors();
      const factor = factors?.totp?.find((f) => f.status === "verified");
      if (listError || !factor) throw new Error("no_factor");
      const { error: verifyError } = await supabase.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
      if (verifyError) throw verifyError;
      onVerified();
    } catch {
      setError(t("mfa.challenge_bad"));
      setCode("");
      inputRef.current?.focus();
    } finally {
      setBusy(false);
    }
  };

  const signOut = async () => {
    markIntentionalSignOut();
    await supabase.auth.signOut().catch(() => undefined);
    window.location.assign("/login");
  };

  return (
    <div className="min-h-screen bg-[#2b2a2f] flex flex-col text-white">
      <SolarSystem />
      <Navbar />
      <main className="flex-1 flex items-center justify-center relative z-10 px-5 py-24">
        <form onSubmit={submit} className="w-full max-w-sm rounded-[2rem] bg-[#232229]/95 border border-white/10 p-6 sm:p-8">
          <span className="w-12 h-12 rounded-2xl bg-primary/20 border border-primary/40 flex items-center justify-center">
            <ShieldCheck className="w-6 h-6 text-[#a5b4fc]" />
          </span>
          <h1 className="text-2xl font-medium mt-4">{t("mfa.challenge_title")}</h1>
          <p className="text-sm text-white/65 font-light leading-relaxed mt-2">{t("mfa.challenge_desc")}</p>
          <input
            ref={inputRef} value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6}
            aria-label={t("mfa.challenge_title") as string}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
            className="mt-5 w-full min-h-[56px] text-center tracking-[0.5em] text-2xl bg-white/5 border border-white/15 rounded-2xl outline-none focus:border-primary"
          />
          {error && <p role="alert" className="text-sm text-[#fca5a5] mt-3">{error}</p>}
          <button type="submit" disabled={code.length !== 6 || busy}
            className="mt-5 w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-primary hover:bg-primary/90 text-white font-medium disabled:opacity-50 outline-none focus-visible:ring-2 focus-visible:ring-white/60">
            {busy && <Loader2 className="w-4 h-4 animate-spin" />} {t("mfa.challenge_submit")}
          </button>
          <button type="button" onClick={signOut}
            className="mt-3 w-full min-h-[44px] rounded-full text-sm text-white/65 hover:text-white outline-none focus-visible:ring-2 focus-visible:ring-white/60">
            {t("mfa.challenge_logout")}
          </button>
        </form>
      </main>
    </div>
  );
}
