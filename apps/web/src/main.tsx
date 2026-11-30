import { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { Store, ShieldCheck, Headphones, Moon, Sun } from 'lucide-react';
import { ErrorBoundary } from '@era/ui';
import { MerchantHome } from './merchant/MerchantHome';
import { PlatformHome } from './platform/PlatformHome';
import { SupportHome } from './platform/SupportHome';
import './style.css';

function App() {
  const [route, setRoute] = useState(location.hash);
  const [dark, setDark] = useState(() => {
    try { return localStorage.getItem('era-web-theme') === 'dark'; } catch { return false; }
  });

  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    try { localStorage.setItem('era-web-theme', dark ? 'dark' : 'light'); } catch { /* ignore */ }
  }, [dark]);

  useEffect(() => {
    const onRouteChange = () => setRoute(location.hash);
    window.addEventListener('hashchange', onRouteChange);
    return () => window.removeEventListener('hashchange', onRouteChange);
  }, []);

  const baseRoute = route.split('?')[0];

  return (
    <>
      <header className="mast">
        <span className="brand">ERA POS</span>
        <nav aria-label="Workspace">
          <a href="#merchant" aria-current={baseRoute !== '#platform' && baseRoute !== '#support' ? 'page' : undefined}>
            <Store size={16} aria-hidden="true" /> Merchant
          </a>
          <a href="#platform" aria-current={baseRoute === '#platform' ? 'page' : undefined}>
            <ShieldCheck size={16} aria-hidden="true" /> ERA operations
          </a>
          <a href="#support" aria-current={baseRoute === '#support' ? 'page' : undefined}>
            <Headphones size={16} aria-hidden="true" /> ERA support
          </a>
          <button
            type="button"
            className="btn-ghost btn-sm"
            style={{ color: 'rgba(255,255,255,0.88)' }}
            aria-pressed={dark}
            aria-label={dark ? 'Switch to light theme' : 'Switch to dark theme'}
            onClick={() => setDark((value) => !value)}
          >
            {dark ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>
        </nav>
      </header>
      <main className="canvas">
        {baseRoute === '#support' ? <SupportHome /> : baseRoute === '#platform' ? <PlatformHome /> : <MerchantHome />}
      </main>
    </>
  );
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary workspace="Merchant and operations workspace">
    <App />
  </ErrorBoundary>,
);
