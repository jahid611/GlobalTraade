"use client";

import React from 'react';
import { motion } from 'framer-motion';
import { useTranslation } from 'react-i18next';
import { Navbar } from '@/components/Navbar';
import { SolarSystem } from '@/components/SolarSystem';

// Page /partenaire : « Organismes utiles ». Globly n'a AUCUN partenariat avec
// ces organismes : ils sont cités à titre d'information, sans logo (un logo
// laisserait croire à un accord). Ne pas les présenter comme partenaires tant
// qu'aucun accord écrit n'existe.

type Organisation = { slug: string; name: string; url: string; descKey: string; descFr: string };

const DESC_BANK = "Banque de réseau proposant des prêts professionnels, notamment pour financer une reprise.";

const GROUPS: { titleKey: string; titleFr: string; items: Organisation[] }[] = [
  {
    titleKey: 'partners.group_support',
    titleFr: 'Financement public et accompagnement',
    items: [
      { slug: 'bpifrance', name: 'Bpifrance', url: 'https://www.bpifrance.fr', descKey: 'partners.desc_bpifrance', descFr: "Banque publique d'investissement : prêts et garanties pour la création et la reprise d'entreprise." },
      { slug: 'initiative-france', name: 'Initiative France', url: 'https://www.initiative-france.fr', descKey: 'partners.desc_initiative', descFr: "Réseau associatif qui accorde des prêts d'honneur, sans intérêt, aux créateurs et repreneurs d'entreprise." },
      { slug: 'cci-france', name: 'CCI France', url: 'https://www.cci.fr', descKey: 'partners.desc_cci', descFr: "Chambres de commerce et d'industrie : information et accompagnement sur la transmission d'entreprise." },
    ],
  },
  {
    titleKey: 'partners.group_banks',
    titleFr: 'Banques',
    items: [
      { slug: 'bnp-paribas', name: 'BNP Paribas', url: 'https://www.bnpparibas.fr', descKey: 'partners.desc_bank', descFr: DESC_BANK },
      { slug: 'credit-agricole', name: 'Crédit Agricole', url: 'https://www.credit-agricole.fr', descKey: 'partners.desc_bank', descFr: DESC_BANK },
      { slug: 'caisse-epargne', name: "Caisse d'Épargne", url: 'https://www.caisse-epargne.fr', descKey: 'partners.desc_bank', descFr: DESC_BANK },
    ],
  },
];

export default function PartnerSpace() {
  const { t } = useTranslation();

  return (
    <div className="min-h-screen bg-transparent text-white selection:bg-primary/30 relative flex flex-col">
      <SolarSystem />
      <Navbar />

      <main className="relative z-10 pt-[16vh] pb-[14vh] px-4 sm:px-[6vw] max-w-[1100px] mx-auto w-full">
        {/* En-tête */}
        <motion.div initial={{ opacity: 0, y: -12 }} animate={{ opacity: 1, y: 0 }} className="text-center mb-10 sm:mb-14">
          <p className="text-[10px] lg:text-sm uppercase tracking-[0.3em] text-[#a9a6ff] font-medium mb-4">
            {t('partners.eyebrow', 'À connaître')}
          </p>
          <h1 className="text-3xl sm:text-4xl md:text-5xl lg:text-6xl font-light tracking-tight text-white [text-shadow:0_2px_14px_rgba(0,0,0,0.55)]">
            {t('partners.title', 'Organismes utiles')}
          </h1>
          <p className="text-white/75 font-light text-sm sm:text-base lg:text-xl mt-4 lg:mt-6 max-w-xl lg:max-w-3xl mx-auto leading-relaxed">
            {t('partners.subtitle', "Banques et réseaux d'accompagnement à connaître pour financer et préparer la reprise ou la cession d'une entreprise.")}
          </p>
          <p className="text-white/55 font-light text-xs sm:text-sm mt-4 max-w-xl mx-auto leading-relaxed">
            {t('partners.disclaimer', "Globly n'a pas de partenariat avec ces organismes ; ils sont cités à titre d'information.")}
          </p>
        </motion.div>

        <div className="space-y-10 sm:space-y-14">
          {GROUPS.map((group, gi) => (
            <motion.section
              key={group.titleKey}
              initial={{ opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.5, delay: 0.1 + gi * 0.1 }}
            >
              <h2 className="text-lg sm:text-xl font-medium text-white/90 mb-4 sm:mb-5">
                {t(group.titleKey, group.titleFr)}
              </h2>
              <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {group.items.map((org) => (
                  <li key={org.slug} className="liquid-glass rounded-2xl border border-white/10 p-5 flex flex-col">
                    <p className="text-lg font-semibold tracking-tight text-white">{org.name}</p>
                    <p className="text-white/60 font-light text-sm leading-relaxed mt-2 flex-1">
                      {t(org.descKey, org.descFr)}
                    </p>
                    <a
                      href={org.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="mt-4 self-start text-sm text-primary hover:text-primary/80 font-medium transition-colors"
                    >
                      {t('partners.visit', 'Site officiel')} ↗
                    </a>
                  </li>
                ))}
              </ul>
            </motion.section>
          ))}
        </div>

        <motion.div
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ delay: 0.5 }}
          className="mt-14 sm:mt-20 text-center"
        >
          <p className="text-white/50 font-light text-sm">
            {t('partners.become', 'Vous représentez un organisme et souhaitez être cité ou proposer un partenariat ?')}{' '}
            <a href="mailto:contact@globly.fr?subject=Globly" className="text-primary hover:text-primary/80 font-medium transition-colors">
              {t('partners.contact_us', 'Écrivez-nous')}
            </a>
          </p>
        </motion.div>
      </main>
    </div>
  );
}
