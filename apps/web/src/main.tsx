import { createRoot } from 'react-dom/client';
import { ErrorBoundary, ThemeToggle } from '@era/ui';
import { MerchantHome } from './merchant/MerchantHome';
import './style.css';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary workspace="Merchant workspace">
    <header className="mast">
      <span className="brand">ERA POS <span className="workspace-name">Store Admin</span></span>
      <nav aria-label="Workspace">
        <ThemeToggle />
      </nav>
    </header>
    <main className="canvas"><MerchantHome /></main>
  </ErrorBoundary>,
);
