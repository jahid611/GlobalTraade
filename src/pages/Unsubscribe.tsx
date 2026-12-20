"use client";

// Page « Se désinscrire », ouverte depuis le lien en bas d'un mail.
// Le lien est signé (fonction email-unsubscribe) : pas besoin de compte.
// Rien n'est fait à l'ouverture (les antivirus ouvrent les liens tout seuls) :
// la personne confirme d'un clic.

import { useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { useTranslation } from "react-i18next";
import { supabase } from "@/integrations/supabase/client";
import { Navbar } from "@/components/Navbar";
import { Footer } from "@/components/Footer";
import { SolarSystem } from "@/components/SolarSystem";
import { Check, Loader2 } from "@/components/icons";

export default function Unsubscribe() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const k = params.get("k");
  const v = params.get("v");
  const s = params.get("s");
  const valid = (k === "m" || k === "a" || k === "p") && !!v && !!s;
  const [state, setState] = useState<"idle" | "busy" | "done" | "invalid" | "error">(valid ? "idle" : "invalid");

  const confirm = async () => {
    setState("busy");
    const { error } = await supabase.functions.invoke("email-unsubscribe", { body: { k, v, s } });
    if (!error) { setState("done"); return; }
    let code: string | null = null;
    try { code = (await (error as { context?: Response }).context?.json())?.error ?? null; } catch { /* illisible */ }
    setState(code === "invalid_link" ? "invalid" : "error");
  };

  const desc = k === "p" ? t("unsub.prospect_desc") : k === "a" ? t("unsub.alerts_desc") : t("unsub.member_desc");

  return (
    <div className="min-h-screen bg-[#2b2a2f] text-white flex flex-col relative overflow-x-hidden">
      <SolarSystem />
      <Navbar />
      <main className="flex-grow pt-[15vh] pb-[10vh] px-5 sm:px-6 max-w-xl mx-auto w-full relative z-10">
        <section className="liquid-glass p-6 sm:p-10 rounded-[2rem] border-white/10">
          <h1 className="text-3xl md:text-4xl font-light tracking-tight mb-4">{t("unsub.title")}</h1>
          {state === "invalid" ? (
            <p role="alert" className="text-white/75 font-light leading-relaxed">{t("unsub.invalid")}</p>
          ) : state === "done" ? (
            <p role="status" className="flex items-start gap-3 text-white/85 font-light leading-relaxed">
              <Check className="w-5 h-5 mt-0.5 shrink-0 text-[#6ee7b7]" /> {t("unsub.done")}
            </p>
          ) : (
            <>
              <p className="text-white/75 font-light leading-relaxed">{desc}</p>
              {state === "error" && <p role="alert" className="text-[#fca5a5] text-sm mt-4">{t("unsub.error")}</p>}
              <button type="button" onClick={confirm} disabled={state === "busy"}
                className="mt-6 w-full sm:w-auto inline-flex items-center justify-center gap-2 min-h-[48px] px-6 rounded-full bg-primary/80 hover:bg-primary text-white text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-white/60 disabled:opacity-60">
                {state === "busy" && <Loader2 className="w-4 h-4 animate-spin" />}
                {t("unsub.confirm")}
              </button>
            </>
          )}
          <Link to="/" className="block mt-6 text-sm text-white/60 underline underline-offset-4 hover:text-white">{t("unsub.home")}</Link>
        </section>
      </main>
      <Footer />
    </div>
  );
}
