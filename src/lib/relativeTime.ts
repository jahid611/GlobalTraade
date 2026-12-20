// « il y a 5 minutes », « 3 hours ago »… dans la langue du site, avec l'API
// native du navigateur (Intl.RelativeTimeFormat) : rien à télécharger, ce qui
// compte pour les éléments affichés sur toutes les pages (cloche des
// notifications). Les pages plus lourdes gardent date-fns (src/lib/dateLocale.ts).

const STEPS: Array<[Intl.RelativeTimeFormatUnit, number]> = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
  ['week', 4.34524],
  ['month', 12],
  ['year', Number.POSITIVE_INFINITY],
];

/** Temps écoulé depuis `date`, formulé dans la langue `language` (français par défaut). */
export function timeAgo(date: Date | string | number, language: string | null | undefined, now: number = Date.now()): string {
  const time = new Date(date).getTime();
  if (Number.isNaN(time)) return '';
  const locale = (language || 'fr').slice(0, 2).toLowerCase();
  let format: Intl.RelativeTimeFormat;
  try {
    format = new Intl.RelativeTimeFormat(locale, { numeric: 'auto' });
  } catch {
    format = new Intl.RelativeTimeFormat('fr', { numeric: 'auto' });
  }
  let value = (time - now) / 1000;
  for (const [unit, size] of STEPS) {
    if (Math.abs(value) < size) {
      // Moins d'une minute : « maintenant » plutôt qu'un compte de secondes.
      if (unit === 'second') return format.format(0, 'second');
      return format.format(Math.round(value), unit);
    }
    value /= size;
  }
  return format.format(Math.round(value), 'year');
}
