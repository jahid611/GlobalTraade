import { BrowserRouter, Routes, Route } from "react-router-dom";
import { SiteBanners } from '@/components/SiteBanners';
import { ScrollMemory } from '@/components/ScrollMemory';
import { RouteMeta } from '@/components/RouteMeta';
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Toaster as SonnerToaster } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { ThemeProvider } from "@/components/ThemeProvider";
import { AuthProvider } from "@/components/AuthProvider";
import { ProtectedRoute } from "@/components/ProtectedRoute";
import { AdminRoute } from "@/components/AdminRoute";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { OfflineGate } from "@/components/OfflineGate";
import { ErrorScreen } from "@/components/ErrorScreen";
import { AccessDenied, SessionExpired, Maintenance, ListingUnavailable } from "@/pages/ErrorPages";
import { LiquidGlassFilters } from "@/components/ui/liquid-glass-button";

import React, { Suspense } from 'react';

// Pages en Lazy Loading
const Index = React.lazy(() => import("./pages/Index"));
const AppMap = React.lazy(() => import("./pages/AppMap"));
const Marketplace = React.lazy(() => import("./pages/Marketplace"));
const ListingPage = React.lazy(() => import("./pages/ListingPage"));
const Dashboard = React.lazy(() => import("./pages/Dashboard"));
const Profile = React.lazy(() => import("./pages/Profile"));
const Settings = React.lazy(() => import("./pages/Settings"));
const Login = React.lazy(() => import("./pages/Login"));
const Messages = React.lazy(() => import("./pages/Messages"));
const Faq = React.lazy(() => import("./pages/Faq"));
const Contact = React.lazy(() => import("./pages/Contact"));
const Terms = React.lazy(() => import("./pages/Terms"));
const Privacy = React.lazy(() => import("./pages/Privacy"));
const Legal = React.lazy(() => import("./pages/Legal"));
const AdminDashboard = React.lazy(() => import("./pages/AdminDashboard"));
const Payment = React.lazy(() => import("./pages/Payment"));
const Projects = React.lazy(() => import("./pages/Projects"));
const SectorNetwork = React.lazy(() => import("./pages/SectorNetwork"));
const Radar = React.lazy(() => import("./pages/Radar"));
const PartnerSpace = React.lazy(() => import("./pages/PartnerSpace"));
const NotFound = React.lazy(() => import("./pages/NotFound"));
const KycReview = React.lazy(() => import("./pages/KycReview"));
const Unsubscribe = React.lazy(() => import("./pages/Unsubscribe"));

// Outils de développement : ces pages n'existent pas sur le site en ligne.
const WelcomeTourPreview = React.lazy(() => import("./pages/WelcomeTourPreview"));
const GlassPreview = React.lazy(() => import("./pages/GlassPreview"));
const ErrorPreview = React.lazy(() => import("./pages/ErrorPreview"));

// Éléments présents sur toutes les pages mais inutiles au premier affichage
// (assistant Globi, notifications, accueil après inscription, visite guidée) :
// chargés à part, juste après la page, pour alléger le paquet principal.
const CessionAssistant = React.lazy(() => import("@/components/assistant/CessionAssistant").then((m) => ({ default: m.CessionAssistant })));
const GlobalNotifications = React.lazy(() => import("@/components/GlobalNotifications").then((m) => ({ default: m.GlobalNotifications })));
const OnboardingGate = React.lazy(() => import("@/components/OnboardingModal").then((m) => ({ default: m.OnboardingGate })));
const WelcomeTourHost = React.lazy(() => import("@/components/welcome-tour/WelcomeTourHost"));

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

// Skeleton moderne au lieu du rond qui tourne
const PageLoaderSkeleton = () => (
  <div className="min-h-screen bg-transparent flex flex-col pt-[20vh] px-[6vw] max-w-6xl mx-auto w-full gap-8 pointer-events-none">
    <div className="h-14 w-[300px] bg-white/5 rounded-full animate-pulse" />
    <div className="h-6 w-[200px] bg-white/5 rounded-full animate-pulse mb-8" />
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 w-full">
      <div className="h-[320px] bg-white/5 rounded-[2rem] animate-pulse" />
      <div className="h-[320px] bg-white/5 rounded-[2rem] animate-pulse" />
      <div className="h-[320px] bg-white/5 rounded-[2rem] animate-pulse hidden md:block" />
    </div>
  </div>
);

// Maintenance : mettre VITE_MAINTENANCE à « true » remplace tout le site par
// l'écran de travaux, le temps d'une intervention.
const IN_MAINTENANCE = import.meta.env.VITE_MAINTENANCE === 'true';

const App = () => IN_MAINTENANCE ? <ErrorScreen kind="maintenance" /> : (
  <ErrorBoundary>
    <OfflineGate />
    <QueryClientProvider client={queryClient}>
      <ThemeProvider attribute="class" defaultTheme="dark" enableSystem>
        <AuthProvider>
          <TooltipProvider>
              <BrowserRouter>
                <ScrollMemory />
                {/* Titre et description de chaque page (référencement) */}
                <RouteMeta />
                {/* Bandeaux, notifications et assistant : masqués pendant un écran d'erreur (voir globals.css) */}
                <div data-app-extras className="contents">
                  <SiteBanners />
                  <Suspense fallback={null}>
                    <GlobalNotifications />
                    <CessionAssistant />
                  </Suspense>
                </div>
                {/* La flèche de retour est désormais intégrée à la Navbar (à droite du logo) */}
                <Suspense fallback={null}>
                  <OnboardingGate />
                  {/* Visite de bienvenue après l'inscription (chargée à part, une seule fois) */}
                  <WelcomeTourHost />
                </Suspense>
                {/* Filtres SVG du verre liquide (réfraction des boutons) */}
                <LiquidGlassFilters />
                <SonnerToaster position="bottom-right" />
                <Suspense fallback={<PageLoaderSkeleton />}>
                  <Routes>
                    <Route path="/" element={<Index />} />
                    <Route path="/login" element={<Login />} />
                    <Route path="/app" element={<AppMap />} />
                    <Route path="/marketplace" element={<Marketplace />} />
                    {/* Page d'une annonce (adresse à partager) ; /app?listing= ouvre toujours la fiche sur la carte */}
                    <Route path="/annonce/:id" element={<ListingPage />} />
                    <Route path="/faq" element={<Faq />} />
                    {/* Essai du verre liquide, en développement local seulement */}
                    {import.meta.env.DEV && <Route path="/apercu-verre" element={<GlassPreview />} />}
                    <Route path="/contact" element={<Contact />} />
                    <Route path="/terms" element={<Terms />} />
                    <Route path="/privacy" element={<Privacy />} />
                    <Route path="/legal" element={<Legal />} />
                    <Route path="/payment" element={<Payment />} />
                    <Route path="/projects" element={<Projects />} />
                    
                    {/* Routes Protégées */}
                    <Route path="/dashboard" element={<ProtectedRoute><Dashboard /></ProtectedRoute>} />
                    <Route path="/messages" element={<ProtectedRoute><Messages /></ProtectedRoute>} />
                    <Route path="/settings" element={<ProtectedRoute><Settings /></ProtectedRoute>} />
                    <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                    <Route path="/profile/:id" element={<Profile />} />
                    <Route path="/secteur" element={<ProtectedRoute><SectorNetwork /></ProtectedRoute>} />
                    <Route path="/radar" element={<ProtectedRoute><Radar /></ProtectedRoute>} />
                    <Route path="/partenaire" element={<PartnerSpace />} />
                    {/* Essai de la visite de bienvenue, en développement local seulement */}
                    {import.meta.env.DEV && <Route path="/apercu-visite" element={<WelcomeTourPreview />} />}
                    
                    {/* Routes Admin */}
                    <Route path="/admin" element={<AdminRoute><AdminDashboard /></AdminRoute>} />
                    {/* Décision d'identité depuis le mail de l'équipe (lien signé, sans connexion) */}
                    <Route path="/verification-identite" element={<KycReview />} />
                    <Route path="/desinscription" element={<Unsubscribe />} />
                    
                    {/* Pages d'erreur avec leur propre adresse */}
                    <Route path="/acces-refuse" element={<AccessDenied />} />
                    <Route path="/session-expiree" element={<SessionExpired />} />
                    <Route path="/maintenance" element={<Maintenance />} />
                    <Route path="/annonce-introuvable" element={<ListingUnavailable />} />
                    {/* Aperçu de tous les écrans d'erreur : en développement seulement */}
                    {import.meta.env.DEV && <Route path="/apercu-erreurs" element={<ErrorPreview />} />}

                    <Route path="*" element={<NotFound />} />
                  </Routes>
                </Suspense>
              </BrowserRouter>
          </TooltipProvider>
        </AuthProvider>
      </ThemeProvider>
    </QueryClientProvider>
  </ErrorBoundary>
);

export default App;