"use client";

import React from 'react';
import { useTranslation } from 'react-i18next';
import { motion } from 'framer-motion';
import { Navbar } from '@/components/Navbar';
import { Footer } from '@/components/Footer';
import { SolarSystem } from '@/components/SolarSystem';

// Pages légales (mentions légales, confidentialité, CGU) : un même gabarit,
// alimenté par une liste de sections. Chaque section a deux clés de traduction,
// `<prefix>.<id>_title` et `<prefix>.<id>_body`. Le corps peut contenir plusieurs
// paragraphes (séparés par une ligne vide) et des lignes « • » : il est affiché
// tel quel grâce à whitespace-pre-line.

export function LegalDocument({ prefix, sections }: { prefix: string; sections: readonly string[] }) {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-[#2b2a2f] text-white flex flex-col font-sans selection:bg-primary/30 relative overflow-x-hidden">
      <div className="fixed inset-0 z-0 overflow-hidden pointer-events-none">
        <motion.div
          animate={{ scale: [1, 1.2, 1], opacity: [0.15, 0.3, 0.15] }}
          transition={{ duration: 15, repeat: Infinity, ease: "easeInOut" }}
          className="absolute -top-[20%] -left-[10%] w-[60vw] h-[60vw] min-w-[500px] min-h-[500px] rounded-full bg-primary/20 blur-[130px]"
        />
        <motion.div
          animate={{ scale: [1, 1.3, 1], opacity: [0.15, 0.25, 0.15] }}
          transition={{ duration: 20, repeat: Infinity, ease: "easeInOut", delay: 2 }}
          className="absolute -bottom-[20%] -right-[10%] w-[60vw] h-[60vw] min-w-[500px] min-h-[500px] rounded-full bg-blue-500/20 blur-[130px]"
        />
      </div>

      <SolarSystem />
      <Navbar />

      <main className="flex-grow pt-[15vh] pb-[10vh] px-4 sm:px-6 max-w-4xl mx-auto w-full relative z-10">

        <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5 }}>
          <h1 className="text-3xl sm:text-4xl md:text-5xl font-light tracking-tight mb-4 break-words">{t(`${prefix}.title`)}</h1>
          <p className="text-white/50 text-base md:text-lg font-light mb-2">{t(`${prefix}.subtitle`)}</p>
          <p className="text-primary text-sm font-medium tracking-wide uppercase mb-8 md:mb-12">{t(`${prefix}.updated`)}</p>
        </motion.div>

        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.5, delay: 0.2 }} className="space-y-6 md:space-y-10">
          {sections.map((id) => (
            <section
              key={id}
              id={id}
              className="liquid-glass p-5 sm:p-8 md:p-10 rounded-[1.5rem] md:rounded-[2rem] border-white/10 flex flex-col text-left scroll-mt-28"
            >
              <h2 className="text-xl md:text-2xl font-medium text-white/90 mb-3 md:mb-4">{t(`${prefix}.${id}_title`)}</h2>
              <div className="text-white/60 font-light leading-relaxed text-base md:text-lg whitespace-pre-line break-words">
                {t(`${prefix}.${id}_body`)}
              </div>
            </section>
          ))}
        </motion.div>

      </main>
      <Footer />
    </div>
  );
}

const SECTIONS = ['editor', 'hosting', 'providers', 'transfers', 'ip', 'report'] as const;

export default function Legal() {
  return <LegalDocument prefix="legal" sections={SECTIONS} />;
}
