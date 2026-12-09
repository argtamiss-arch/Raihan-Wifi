import { useEffect, useState } from 'react';
import { onAuthStateChanged, signOut, type User as FirebaseUser } from 'firebase/auth';
import { auth } from './firebase';
import { apiFetch, getStoredToken, setStoredToken } from './lib/api';
import {
  FALLBACK_PACKAGES,
  FALLBACK_PLANS,
  FALLBACK_ROUTER_MODELS,
} from './lib/fallbackCatalog';
import type { AuthUser, Plan, RouterModel, WifiPackage } from './types';
import { LandingPage } from './components/LandingPage';
import { AuthModal } from './components/AuthModal';
import { OperatorDashboard } from './components/OperatorDashboard';
import { AdminDashboard } from './components/AdminDashboard';

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return localStorage.getItem('raihan_wifi_theme') === 'dark';
    } catch {
      return false;
    }
  });
  const [plans, setPlans] = useState<Plan[]>(FALLBACK_PLANS);
  const [routerModels, setRouterModels] = useState<RouterModel[]>(FALLBACK_ROUTER_MODELS);
  const [defaultPackages, setDefaultPackages] = useState<WifiPackage[]>(FALLBACK_PACKAGES);
  const [user, setUser] = useState<AuthUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [firebaseReady, setFirebaseReady] = useState(false);
  const [view, setView] = useState<'landing' | 'console'>('landing');
  const [activePanel, setActivePanel] = useState<'admin' | 'operator'>('operator');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<'login' | 'register'>('login');
  const [initializing, setInitializing] = useState(() => Boolean(getStoredToken()));

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (fbUser) => {
      setFirebaseUser(fbUser);
      setFirebaseReady(true);
    });
    return unsubscribe;
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem('raihan_wifi_theme', darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  useEffect(() => {
    async function bootstrap() {
      const token = getStoredToken();
      if (token) {
        try {
          const me = await apiFetch<{ user: AuthUser }>('/api/auth/me');
          setUser(me.user);
          setActivePanel(me.user.role === 'admin' ? 'admin' : 'operator');
          setView('console');
        } catch {
          setStoredToken(null);
        } finally {
          setInitializing(false);
        }
      }

      try {
        const catalog = await apiFetch<{
          plans: Plan[];
          router_models: RouterModel[];
          default_packages?: WifiPackage[];
        }>('/api/public/catalog');
        if (catalog.plans?.length) setPlans(catalog.plans);
        if (catalog.router_models?.length) setRouterModels(catalog.router_models);
        if (catalog.default_packages?.length) setDefaultPackages(catalog.default_packages);
      } catch {
        // fallback catalog already loaded for static hosting (e.g. GitHub Pages)
      }
    }

    void bootstrap();
  }, []);

  async function handleLogout() {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore logout error
    }
    try {
      if (auth.currentUser) {
        await signOut(auth);
      }
    } catch {
      // ignore firebase signout error
    }
    setStoredToken(null);
    setUser(null);
    setActivePanel('operator');
    setView('landing');
  }

  if (initializing) {
    return (
      <div className="min-h-screen bg-slate-50 dark:bg-slate-950 flex items-center justify-center">
        <div className="text-sm font-medium text-slate-600 dark:text-slate-400">
          Loading Raihan WiFi Zone...
        </div>
      </div>
    );
  }

  if (view === 'console' && user) {
    if (user.role === 'admin' && activePanel === 'admin') {
      return (
        <AdminDashboard
          user={user}
          darkMode={darkMode}
          onToggleDarkMode={() => setDarkMode((d) => !d)}
          onBackToLanding={() => setView('landing')}
          onSwitchToOperator={() => setActivePanel('operator')}
          onLogout={handleLogout}
        />
      );
    }

    return (
      <OperatorDashboard
        user={user}
        firebaseUid={firebaseReady && firebaseUser?.emailVerified ? firebaseUser.uid : null}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onBackToLanding={() => setView('landing')}
        onSwitchToSuperAdmin={(adminUser) => {
          setUser(adminUser);
          setActivePanel('admin');
        }}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <>
      <LandingPage
        plans={plans}
        routerModels={routerModels}
        defaultPackages={defaultPackages}
        user={user}
        darkMode={darkMode}
        onToggleDarkMode={() => setDarkMode((d) => !d)}
        onOpenAuth={(mode) => {
          setAuthMode(mode);
          setAuthModalOpen(true);
        }}
        onEnterConsole={() => setView('console')}
      />
      <AuthModal
        isOpen={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={(authedUser) => {
          setUser(authedUser);
          setActivePanel(authedUser.role === 'admin' ? 'admin' : 'operator');
          setAuthModalOpen(false);
          setView('console');
        }}
      />
    </>
  );
}
