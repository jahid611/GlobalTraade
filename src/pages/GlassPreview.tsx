// Page d'essai (temporaire) : le verre actuel de Globly comparé à deux verres liquides
// (21st « designali » et Liqui), sur le vrai décor du site.
import type { ReactNode } from "react";
import { SolarSystem } from "@/components/SolarSystem";
import { LiquidButton } from "@/components/ui/liquid-glass-button";
// Feuille de Liqui écrite pour Tailwind 4 : chargée brute, sans passer par Tailwind 3.
import liquiCss from "@liqui-design/glass/styles.css?raw";
import { LiquiGlass } from "@liqui-design/glass";
import { Button as LqButton } from "@/components/liqui/button";
import { MagnifyingGlass, Heart, ArrowRight, Storefront } from "@/components/icons";
import { LiquidNavbar, NimbusIcons } from "@/components/ui/liquid-glass-navbar";

type Mode = "avant" | "apres" | "liqui";

const TITLES: Record<Mode, string> = {
  avant: "Avant — verre actuel",
  apres: "21st — designali",
  liqui: "Liqui — liqui.design",
};

/** Une surface de verre dans le style choisi. */
function Surface({ mode, radius, className = "", children }: { mode: Mode; radius: number; className?: string; children: ReactNode }) {
  if (mode === "liqui") {
    return (
      <LiquiGlass radius={radius} className={className} contentClassName={className.includes("flex") ? "flex items-center gap-3 w-full" : undefined}>
        {children}
      </LiquiGlass>
    );
  }
  const glass = mode === "avant" ? "liquid-glass border-white/10" : "liquid-glass-premium";
  return <div className={`${glass} ${className}`} style={{ borderRadius: radius }}>{children}</div>;
}

function Buttons({ mode }: { mode: Mode }) {
  if (mode === "avant") {
    return (
      <>
        <button className="px-8 h-12 rounded-full liquid-glass bg-primary/20 border-primary/40 text-white text-[15px] font-medium">Découvrir les annonces</button>
        <button className="glass-button h-12 px-6">Se connecter</button>
      </>
    );
  }
  if (mode === "apres") {
    return (
      <>
        <LiquidButton tone="brand">Découvrir les annonces <ArrowRight size={18} /></LiquidButton>
        <LiquidButton>Se connecter</LiquidButton>
      </>
    );
  }
  return (
    <>
      <LqButton variant="accent" className="rounded-full">Découvrir les annonces <ArrowRight size={16} /></LqButton>
      <LqButton>Se connecter</LqButton>
    </>
  );
}

function FavButton({ mode }: { mode: Mode }) {
  if (mode === "avant") return <button className="glass-button size-11"><Heart size={18} /></button>;
  if (mode === "apres") return <LiquidButton size="icon" className="size-11"><Heart size={18} /></LiquidButton>;
  return <LqButton aria-label="Favori"><Heart size={16} /></LqButton>;
}

function Sample({ mode }: { mode: Mode }) {
  return (
    <div className="flex flex-col gap-5">
      <p className="text-center text-xs font-semibold tracking-[0.25em] uppercase text-white/70">{TITLES[mode]}</p>

      <div className="flex flex-wrap items-center justify-center gap-3 min-h-14">
        <Buttons mode={mode} />
      </div>

      {/* Barre de recherche */}
      <Surface mode={mode} radius={28} className="h-14 flex items-center gap-3 px-5">
        <MagnifyingGlass size={20} className="text-white/70" />
        <span className="text-white/70 text-[15px] truncate">Boulangerie, garage…</span>
      </Surface>

      {/* Carte d'annonce */}
      <Surface mode={mode} radius={24} className="overflow-hidden">
        <div className="aspect-[21/9] relative" style={{ background: "linear-gradient(135deg, rgba(89,85,232,0.45), rgba(53,51,177,0.15) 55%, rgba(43,42,47,0.5))" }}>
          <span className="absolute inset-0 flex items-center justify-center text-4xl font-light text-white/80">B</span>
          <div className="absolute top-3 right-3"><FavButton mode={mode} /></div>
        </div>
        <div className="p-5">
          <p className="text-white text-lg font-medium">Boulangerie de quartier</p>
          <p className="text-white/70 text-sm mt-1">Lille · CA 420 000 € · 6 salariés</p>
          <p className="text-white text-xl font-semibold mt-3">280 000 €</p>
        </div>
      </Surface>

      {/* Carte de présentation */}
      <Surface mode={mode} radius={32} className="p-6">
        <Storefront size={26} className="text-white mb-3" />
        <p className="text-white text-lg font-medium">Vendez sans commission</p>
        <p className="text-white/75 text-sm leading-relaxed mt-2">Publiez votre affaire en quelques minutes et échangez avec des repreneurs vérifiés.</p>
      </Surface>
    </div>
  );
}

export default function GlassPreview() {
  return (
    <div className="min-h-screen bg-[#2b2a2f] text-white relative">
      <SolarSystem />
      <style>{liquiCss}</style>
      <div className="relative z-10 max-w-7xl mx-auto px-6 py-8">
        <h1 className="text-center text-2xl font-semibold mb-6">Essai du verre liquide</h1>
        {/* Barre de navigation Nimbus « Waterline » : la goutte suit l'onglet choisi */}
        <div className="flex flex-col items-center gap-2 mb-10">
          <p className="text-xs font-semibold tracking-[0.25em] uppercase text-white/70">Nimbus — barre de navigation</p>
          <LiquidNavbar
            tone="dark"
            items={[
              { label: "Accueil", icon: NimbusIcons.home, fx: "glow" },
              { label: "Annonces", icon: <Storefront size={18} />, fx: "pop" },
              { label: "Carte", icon: NimbusIcons.globe, fx: "spin" },
              { label: "Favoris", icon: <Heart size={18} />, fx: "pop" },
              { label: "Profil", icon: NimbusIcons.user, fx: "wave" },
            ]}
          />
          <p className="text-xs text-white/50">Cliquez sur les onglets pour voir la goutte se déplacer</p>
        </div>
        <div className="grid md:grid-cols-3 gap-8">
          <Sample mode="avant" />
          <Sample mode="apres" />
          <Sample mode="liqui" />
        </div>
      </div>
    </div>
  );
}
