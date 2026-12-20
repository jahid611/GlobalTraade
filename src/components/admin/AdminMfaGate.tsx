"use client";

// Double vérification OBLIGATOIRE pour l'administration.
//
// La base ne reconnaît un administrateur que si sa session a passé un code à
// 6 chiffres (niveau « aal2 », voir supabase/migrations_revue/10_admin_reference.sql).
// Cet écran :
//  - sans application d'authentification enregistrée : la fait enregistrer
//    (QR code à scanner, puis premier code) ;
//  - avec une application mais une session « mot de passe seul » : demande le code ;
//  - sinon : ouvre l'administration.
// Page interne, en français (comme toute l'administration).

import React, { useCallback, useEffect, useState } from "react";
import { supabase } from "@/integrations/supabase/client";
import { Loader2, ShieldCheck } from "@/components/icons";
import { Navbar } from "@/components/Navbar";
import { SolarSystem } from "@/components/SolarSystem";
import { MfaChallenge } from "@/components/MfaChallenge";
import { showError } from "@/utils/toast";

type State = "loading" | "ok" | "challenge" | "enroll" | "error";

export function AdminMfaGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<State>("loading");
  const [enrolling, setEnrolling] = useState<{ id: string; qr: string; secret: string } | null>(null);
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);

  const check = useCallback(async () => {
    const { data: level, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || !level) { setState("error"); return; }
    if (level.currentLevel === "aal2") { setState("ok"); return; }
    setState(level.nextLevel === "aal2" ? "challenge" : "enroll");
  }, []);

  useEffect(() => { check(); }, [check]);

  const startEnroll = async () => {
    setBusy(true);
    // un essai abandonné laisse un facteur « non vérifié » qui bloque un nouvel enregistrement
    const { data: list } = await supabase.auth.mfa.listFactors();
    for (const f of (list?.all || []).filter((f) => f.status !== "verified")) {
      await supabase.auth.mfa.unenroll({ factorId: f.id });
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Globly admin ${new Date().toISOString().slice(0, 10)}` });
    setBusy(false);
    if (error || !data) { showError(error?.message || "Enregistrement impossible. Vérifiez que l'authentification à deux facteurs (TOTP) est activée dans Supabase."); return; }
    setEnrolling({ id: data.id, qr: data.totp.qr_code, secret: data.totp.secret });
    setCode("");
  };

  const confirmEnroll = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!enrolling || code.length !== 6) return;
    setBusy(true);
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: enrolling.id, code });
    setBusy(false);
    if (error) { showError("Code incorrect. Réessayez avec le code affiché maintenant."); setCode(""); return; }
    setEnrolling(null);
    await check();
  };

  if (state === "ok") return <>{children}</>;
  if (state === "challenge") return <MfaChallenge onVerified={check} />;

  return (
    <div className="min-h-screen bg-[#2b2a2f] flex flex-col text-white">
      <SolarSystem />
      <Navbar />
      <main className="flex-1 flex items-center justify-center relative z-10 px-5 py-24">
        {state === "loading" ? (
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
        ) : state === "error" ? (
          <p className="text-white/70">Impossible de vérifier la double authentification. Rechargez la page.</p>
        ) : (
          <div className="w-full max-w-md rounded-[2rem] bg-[#232229]/95 border border-white/10 p-6 sm:p-8">
            <span className="w-12 h-12 rounded-2xl bg-primary/20 border border-primary/40 flex items-center justify-center">
              <ShieldCheck className="w-6 h-6 text-[#a5b4fc]" />
            </span>
            <h1 className="text-2xl font-medium mt-4">Double vérification obligatoire</h1>
            <p className="text-sm text-white/65 font-light leading-relaxed mt-2">
              L'administration n'est accessible qu'avec un code à 6 chiffres en plus du mot de passe. Installez une application
              d'authentification (Google Authenticator, Microsoft Authenticator, 1Password…) puis enregistrez Globly.
            </p>
            {!enrolling ? (
              <button type="button" onClick={startEnroll} disabled={busy}
                className="mt-6 w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-primary hover:bg-primary/90 text-white font-medium disabled:opacity-50">
                {busy && <Loader2 className="w-4 h-4 animate-spin" />} Enregistrer mon application
              </button>
            ) : (
              <form onSubmit={confirmEnroll} className="mt-6">
                <p className="text-sm text-white/80">1. Scannez ce QR code avec l'application.</p>
                <img src={enrolling.qr} alt="QR code à scanner avec l'application d'authentification" className="mt-3 w-48 h-48 rounded-xl bg-white p-2 mx-auto" />
                <p className="text-xs text-white/55 mt-3 break-all">Ou saisissez la clé à la main : <span className="font-mono text-white/80">{enrolling.secret}</span></p>
                <label htmlFor="admin-mfa-code" className="block text-sm text-white/80 mt-5">2. Tapez le code à 6 chiffres affiché.</label>
                <input id="admin-mfa-code" value={code} inputMode="numeric" autoComplete="one-time-code" maxLength={6}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  className="mt-2 w-full min-h-[56px] text-center tracking-[0.5em] text-2xl bg-white/5 border border-white/15 rounded-2xl outline-none focus:border-primary" />
                <button type="submit" disabled={code.length !== 6 || busy}
                  className="mt-4 w-full inline-flex items-center justify-center gap-2 min-h-[48px] rounded-full bg-primary hover:bg-primary/90 text-white font-medium disabled:opacity-50">
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />} Activer et ouvrir l'administration
                </button>
              </form>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
