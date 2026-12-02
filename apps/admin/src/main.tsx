import { createRoot } from 'react-dom/client';
import { Action, ErrorBoundary, ThemeToggle, request } from '@era/ui';
import { useEffect, useState } from 'react';
import { PlatformHome } from './platform/PlatformHome';
import { SupportHome } from './platform/SupportHome';
import { restoreToken, startLogin } from './staff-login';
import './style.css';

function Admin() {
  const [staff,setStaff] = useState<{ token: string; roles: string[] }>();
  const [error,setError] = useState('');
  const [hash,setHash] = useState(location.hash);
  useEffect(() => {
    const navigate = () => setHash(location.hash);
    window.addEventListener('hashchange',navigate);
    void restoreToken().then(async token => {
      navigate();
      if (!token) return;
      const { roles } = await request<{roles: string[]}>('platform/identity',token);
      setStaff({token,roles});
    }).catch(e => setError(e.message));
    return () => window.removeEventListener('hashchange',navigate);
  },[]);
  function clearSession() {
    sessionStorage.removeItem('era.staff.session');
    setStaff(undefined);
  }
  useEffect(() => {
    const expired = (event: Event) => {
      if ((event as CustomEvent<string>).detail === sessionStorage.getItem('era.staff.session')) {
        clearSession();
        setError('Your staff session ended. Sign in again.');
      }
    };
    window.addEventListener('era-session-expired',expired);
    return () => window.removeEventListener('era-session-expired',expired);
  },[]);
  const operations = staff?.roles.some(role => role === 'admin' || role === 'finance');
  const support = staff?.roles.includes('support');
  const showSupport = support && (!operations || hash === '#support');
  return <>
    <header className="mast"><span className="brand">ERA Admin</span>
      <nav aria-label="Workspace">
        {operations && <a href="#platform" aria-current={!showSupport ? 'page' : undefined}>Operations</a>}
        {support && <a href="#support" aria-current={showSupport ? 'page' : undefined}>Support</a>}
        <ThemeToggle />
        {staff && <Action title="Sign out" run={async () => {
          await request('platform/login/sign-out',staff.token,{});
          clearSession();
          setError('');
          return '';
        }} />}
      </nav>
    </header>
    <main className="canvas">{!staff ? <section className="staff-entry" aria-labelledby="staff-entry-title">
      <h1 id="staff-entry-title">Staff access</h1>
      {error && <p role="alert">{error}</p>}
      <Action title="Staff sign in" description="Use your ERA staff account. Password recovery is available on the sign-in screen." run={async () => { await startLogin(); return ''; }} />
    </section> : showSupport ? <SupportHome token={staff.token} /> : <PlatformHome token={staff.token} />}</main>
  </>;
}

createRoot(document.getElementById('root')!).render(<ErrorBoundary workspace="Admin workspace"><Admin /></ErrorBoundary>);
