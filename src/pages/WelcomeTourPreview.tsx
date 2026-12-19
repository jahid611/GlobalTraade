import React, { Suspense, useState } from 'react';
import { Link } from 'react-router-dom';
import { ACCOUNT_LABELS, type AccountType } from '@/components/welcome-tour/features';

// Page d'essai de la visite de bienvenue (sur la maquette du site), réservée au
// développement local : on choisit un profil, on lance, rien n'est enregistré.

const WelcomeTour = React.lazy(() => import('@/components/welcome-tour/Spotlight'));

export default function WelcomeTourPreview() {
  const [accountType, setAccountType] = useState<AccountType>('repreneur');
  const [running, setRunning] = useState(false);
  const [last, setLast] = useState<string | null>(null);

  return (
    <div className="min-h-screen bg-[#07070d] text-white px-6 py-12">
      <div className="mx-auto max-w-4xl">
        <p className="text-xs uppercase tracking-[0.3em] text-white/40">Essai · développement</p>
        <h1 className="mt-3 font-['Unbounded'] text-3xl font-semibold">Visite de bienvenue</h1>
        <p className="mt-3 max-w-2xl text-white/60">
          Ce que voit un nouveau membre juste après avoir répondu aux questions d'inscription.
          Choisissez un profil, puis lancez.
        </p>

        <div className="mt-8 flex flex-wrap items-center gap-2">
          <span className="mr-2 text-sm text-white/50">Profil :</span>
          {(Object.keys(ACCOUNT_LABELS) as AccountType[]).map((a) => (
            <button
              key={a}
              onClick={() => setAccountType(a)}
              className={`rounded-full px-4 py-2 text-sm transition-colors ${
                accountType === a ? 'bg-white text-black' : 'bg-white/[0.06] text-white/70 hover:bg-white/10'
              }`}
            >
              {ACCOUNT_LABELS[a]}
            </button>
          ))}
        </div>

        <button
          onClick={() => { setLast(null); setRunning(true); }}
          className="mt-10 rounded-full bg-primary px-8 py-4 font-semibold shadow-[0_10px_40px_rgba(89,85,232,0.45)] hover:brightness-110"
        >
          Lancer la visite
        </button>
        {last !== null && (
          <p className="mt-4 text-sm text-white/50">
            Visite terminée{last ? <> : le membre serait envoyé vers <Link to={last} className="text-primary underline">{last}</Link></> : ' (passée).'}
          </p>
        )}
      </div>

      {running && (
        <Suspense fallback={null}>
          <WelcomeTour
            key={accountType}
            accountType={accountType}
            firstName="Camille"
            onFinish={(route) => { setRunning(false); setLast(route ?? ''); }}
          />
        </Suspense>
      )}
    </div>
  );
}
