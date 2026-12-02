import { createRoot } from 'react-dom/client';
import { ErrorBoundary, ThemeToggle } from '@era/ui';
import { Store } from 'lucide-react';
import { MerchantHome } from './merchant/MerchantHome';
import './style.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary workspace="Merchant workspace">
    <header className="mast">
      <span className="brand">ERA POS</span>
      <nav aria-label="Workspace">
        <a href="#merchant" aria-current="page"><Store size={16} aria-hidden="true" /> Merchant</a>
        <ThemeToggle />
      </nav>
    </header>
    <main className="canvas"><MerchantHome /></main>
  </ErrorBoundary>,
);
