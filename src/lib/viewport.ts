// Zoom : le site laisse chacun agrandir la page (accessibilité, WCAG 1.4.4).
//
// index.html ne bloque plus le zoom (ni `user-scalable=no` ni `maximum-scale`).
// Seule exception, iPhone et iPad : Safari y agrandit d'office la page dès
// qu'on touche un champ dont le texte fait moins de 16 px, et la laisse
// agrandie. `maximum-scale=1` empêche ce saut, et Safari iOS ne s'en sert
// PAS pour bloquer le zoom à deux doigts (il l'ignore depuis iOS 10) : le
// zoom volontaire reste donc possible partout.

/** iPhone, iPad (y compris iPadOS qui se présente comme un Mac tactile). */
export function isAppleTouchDevice(nav: Pick<Navigator, 'userAgent' | 'maxTouchPoints'> = navigator): boolean {
  if (/iPhone|iPad|iPod/i.test(nav.userAgent)) return true;
  return /Macintosh/i.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1;
}

/** Contenu de la balise viewport pour cet appareil. */
export function viewportContent(appleTouch: boolean): string {
  const base = 'width=device-width, initial-scale=1.0, viewport-fit=cover';
  return appleTouch ? `${base}, maximum-scale=1.0` : base;
}

export function installViewport(): void {
  if (typeof document === 'undefined') return;
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
  if (!meta) return;
  meta.content = viewportContent(isAppleTouchDevice());
}
