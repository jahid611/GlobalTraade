// Monitoring d'erreurs en production (Sentry).
// Inactif tant que VITE_SENTRY_DSN n'est pas définie au moment du build
// (secret GitHub SENTRY_DSN, transmis par .github/workflows/deploy.yml).
// Aucune donnée n'est envoyée sans DSN : le code devient un no-op, y compris
// en local. Le SDK Sentry n'est téléchargé que si le DSN existe, pour ne pas
// alourdir le premier chargement du site.

const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
const release = import.meta.env.VITE_RELEASE as string | undefined;

type SentryModule = typeof import('@sentry/react');
let sentry: Promise<SentryModule> | null = null;

export function initMonitoring() {
  if (!dsn || sentry) return;
  sentry = import('@sentry/react').then((Sentry) => {
    Sentry.init({
      dsn,
      environment: import.meta.env.MODE,
      release: release || undefined,
      // Erreurs uniquement (pas de replay ni de tracing : léger et sans
      // données de navigation utilisateur).
      sampleRate: 1.0,
      sendDefaultPii: false,
      // Les adresses portent des identifiants (filtres Supabase) et, au retour
      // d'une connexion, des jetons : on ne garde que le chemin.
      beforeSend(event) {
        if (event.request?.url) event.request.url = event.request.url.split(/[?#]/)[0];
        return event;
      },
      beforeBreadcrumb(crumb) {
        if (crumb.category === 'console') return null;
        if (crumb.data?.url) crumb.data.url = String(crumb.data.url).split(/[?#]/)[0];
        if (crumb.data?.from) crumb.data.from = String(crumb.data.from).split(/[?#]/)[0];
        if (crumb.data?.to) crumb.data.to = String(crumb.data.to).split(/[?#]/)[0];
        return crumb;
      },
      // Bruit connu sans valeur d'action
      ignoreErrors: [
        'ResizeObserver loop',
        'Network request failed',
        'Failed to fetch',
        'Load failed',
      ],
    });
    return Sentry;
  });
  // Un échec de téléchargement du SDK ne doit jamais casser le site.
  sentry.catch(() => { sentry = null; });
}

// À appeler depuis l'ErrorBoundary : remonte l'erreur avec le composant en cause.
export function captureBoundaryError(error: Error, componentStack?: string | null) {
  if (!dsn || !sentry) return;
  sentry
    .then((Sentry) => {
      Sentry.captureException(error, {
        contexts: { react: { componentStack: componentStack || undefined } },
      });
    })
    .catch(() => undefined);
}
