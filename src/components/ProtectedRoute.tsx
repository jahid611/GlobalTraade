"use client";

import React, { useEffect, useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from './AuthProvider';
import { supabase } from '@/integrations/supabase/client';
import { Loader2 } from '@/components/icons';
import { Navbar } from './Navbar';
import { SolarSystem } from './SolarSystem';
import { rememberSession, sessionWasLost } from '@/lib/sessionMemory';
import { useTourPageDemo } from '@/components/welcome-tour/tourBus';
import { MfaChallenge } from './MfaChallenge';

export const ProtectedRoute = ({ children }: { children: React.ReactNode }) => {
  const { user, loading } = useAuth();
  const location = useLocation();
  // la scène que la visite de bienvenue joue, s'il y en a une (voir plus bas)
  const tourDemo = useTourPageDemo();

  // Double authentification : une session issue du seul mot de passe est en
  // « aal1 ». Si le compte attend un code de sécurité, elle ne doit ouvrir
  // aucune page — sinon il suffirait de quitter l'écran du code pour entrer.
  // null = pas encore vérifié.
  const [mfaPending, setMfaPending] = useState<boolean | null>(null);
  // Utilisateur dont le niveau d'assurance a déjà été vérifié avec succès.
  const verifiedFor = useRef<string | null>(null);
  // vrai quand le niveau d'assurance n'a pas pu être lu (on renvoie alors à la connexion)
  const [levelUnknown, setLevelUnknown] = useState(false);

  useEffect(() => {
    let cancelled = false;
    if (!user) { verifiedFor.current = null; setMfaPending(false); return; }
    const userId = user.id;
    // Nouvel utilisateur (ou session jamais vérifiée) : rien ne s'ouvre avant
    // la réponse. Une simple re-vérification garde la page affichée.
    if (verifiedFor.current !== userId) setMfaPending(null);
    // Le niveau d'assurance doit être CONNU pour ouvrir la page : l'appel ne
    // lève pas forcément, il peut renvoyer `{ error }`. En cas d'échec on
    // réessaie une fois, puis on reste fermé (renvoi vers /login).
    const readLevel = async () => {
      try {
        const { data, error } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
        if (error || !data) return null;
        return data;
      } catch {
        return null;
      }
    };
    (async () => {
      const level = (await readLevel()) ?? (await readLevel());
      if (cancelled) return;
      if (level) {
        const pending = level.nextLevel === 'aal2' && level.currentLevel !== 'aal2';
        verifiedFor.current = pending ? null : userId;
        setLevelUnknown(false);
        setMfaPending(pending);
        return;
      }
      // Échec d'une simple re-vérification (rafraîchissement du jeton) alors
      // que cette session a déjà été validée : on ne jette pas l'utilisateur
      // dehors. Sinon, on reste fermé.
      if (verifiedFor.current !== userId) { setLevelUnknown(true); setMfaPending(true); }
    })();
    return () => { cancelled = true; };
  }, [user]);

  // 1. Si Supabase est encore en train de vérifier, on affiche un loader propre
  if (loading || (user && mfaPending === null)) {
    return (
      <div className="min-h-screen bg-[#2b2a2f] flex flex-col text-white">
        <SolarSystem />
        <Navbar />
        <div className="flex-1 flex items-center justify-center relative z-10">
          <Loader2 className="w-10 h-10 text-primary animate-spin" />
        </div>
      </div>
    );
  }

  // 2. Si la vérification est finie et qu'il n'y a pas d'utilisateur, on le vire
  if (!user) {
    // Visite de bienvenue en cours : le tableau de bord et la prospection se
    // montrent avec un contenu fictif, en mémoire (aucune donnée réelle, aucune
    // requête pour ce contenu). La levée ne vaut que pour la page où la visite
    // joue sa scène, et seulement tant qu'elle la joue.
    if (tourDemo && `/${tourDemo.page}` === location.pathname) return <>{children}</>;

    // Une session existait dans cet onglet et personne ne s'est déconnecté :
    // elle a expiré. On le dit, au lieu de renvoyer sèchement à la connexion.
    if (sessionWasLost()) return <Navigate to="/session-expiree" replace />;
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  rememberSession();

  // 3. Niveau impossible à vérifier → retour à la connexion. Code de sécurité
  //    attendu (compte avec application d'authentification, comme les
  //    administrateurs) → on le demande ici, puis la page s'ouvre.
  if (mfaPending && levelUnknown) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (mfaPending) {
    return <MfaChallenge onVerified={() => { verifiedFor.current = user.id; setMfaPending(false); }} />;
  }

  // 4. Sinon, on affiche la page demandée
  return <>{children}</>;
};