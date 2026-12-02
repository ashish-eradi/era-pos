import { createRoot } from 'react-dom/client';
import { ErrorBoundary, ThemeToggle } from '@era/ui';
import { useEffect, useState } from 'react';
import { PlatformHome } from './platform/PlatformHome';
import { SupportHome } from './platform/SupportHome';
import './style.css';

function Admin() {
  const [support, setSupport] = useState(location.hash === '#support');
  useEffect(() => {
    const navigate = () => setSupport(location.hash === '#support');
    window.addEventListener('hashchange', navigate);
    return () => window.removeEventListener('hashchange', navigate);
  }, []);
  return <>
    <header className="mast">
      <span className="brand">ERA Admin</span>
      <nav aria-label="Workspace">
        <a href="#platform" aria-current={support ? undefined : 'page'}>Operations</a>
        <a href="#support" aria-current={support ? 'page' : undefined}>Support</a>
        <ThemeToggle />
      </nav>
    </header>
    <main className="canvas">{support ? <SupportHome /> : <PlatformHome />}</main>
  </>;
}

createRoot(document.getElementById('root')!).render(<ErrorBoundary workspace="Admin workspace"><Admin /></ErrorBoundary>);
