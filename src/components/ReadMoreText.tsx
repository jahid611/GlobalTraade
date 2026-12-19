import React, { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronDown } from '@/components/icons';

// Texte long allégé sur téléphone : le début seul, le reste derrière
// « En savoir plus » (rien n'est retiré). Sur ordinateur (md et plus) : le
// texte entier, sans bouton.

// Coupe après la première phrase ; si elle est trop courte pour dire l'essentiel
// (« Bpifrance est la banque publique… »), garde aussi la suivante.
export function splitLead(text: string, minLead = 70): { lead: string; rest: string } {
  const sentenceEnd = (from: number) => {
    const i = text.slice(from).search(/[.!?](\s|$)/);
    return i < 0 ? -1 : from + i;
  };
  let cut = sentenceEnd(0);
  if (cut >= 0 && cut < minLead) {
    const next = sentenceEnd(cut + 1);
    if (next >= 0) cut = next;
  }
  if (cut < 0) return { lead: text, rest: '' };
  return { lead: text.slice(0, cut + 1), rest: text.slice(cut + 1).trim() };
}

export function ReadMoreText({ text, className = '', actions }: {
  text: string;
  /** classes du paragraphe (taille, couleur, marges) */
  className?: string;
  /** éléments affichés sur la ligne du bouton, ex. un lien (visibles aussi sur ordinateur) */
  actions?: React.ReactNode;
}) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const { lead, rest } = splitLead(text);
  return (
    <>
      <p className={`md:hidden ${className}`}>
        {lead}
        {open && rest ? <span className="block mt-2">{rest}</span> : null}
      </p>
      <p className={`hidden md:block ${className}`}>{text}</p>
      {(rest || actions) && (
        <div className={`mt-3 flex flex-wrap items-center gap-x-5 gap-y-2 ${actions ? '' : 'md:hidden'}`}>
          {rest && (
            <button type="button" onClick={() => setOpen(o => !o)} aria-expanded={open}
              className="md:hidden inline-flex items-center gap-1 text-sm font-medium text-primary">
              {open ? t('calc.help.less', 'Réduire') : t('calc.help.more', 'En savoir plus')}
              <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
            </button>
          )}
          {actions}
        </div>
      )}
    </>
  );
}
