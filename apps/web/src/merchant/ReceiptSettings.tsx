import { useEffect, useState } from 'react';
import { Settings, Plus, Trash2 } from 'lucide-react';
import { AlertBanner, Card, SkeletonBlock } from '@era/ui';
import { Action, request, values } from '../onboarding';

type SettingsData = {
  name: string;
  legalName: string;
  address: string;
  gstin: string;
  country: string;
  inclusive: boolean;
  cessRates?: Record<string, number>;
  rates: Record<string, number>;
  brand: { header?: string; footer?: string; returnPolicy?: string; logo?: string };
};

export function ReceiptSettings({ path, token }: { path: string; token: string }) {
  const [settings, setSettings] = useState<SettingsData>();
  const [rates, setRates] = useState<Array<[string, string, string]>>([]);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    void request<SettingsData>(path, token)
      .then((result) => {
        if (active) {
          setSettings(result);
          setRates(Object.entries(result.rates ?? {}).map(([k, v]) => [k, String(v), String(result.cessRates?.[k] ?? '')]));
        }
      })
      .catch((failure) => {
        if (active) setError(String(failure.message));
      });
    return () => {
      active = false;
    };
  }, [path, token]);

  if (error) return <AlertBanner tone="err">{error}</AlertBanner>;
  if (!settings) return <SkeletonBlock label="Loading receipt settings…" />;

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1.35fr) minmax(18rem, 0.85fr)', gap: '1rem', alignItems: 'start' }}>
      <Card title={<span className="era-row"><Settings size={18} aria-hidden="true" /> Store identity &amp; tax rules</span>}>
        <Action
          title="Save receipt details"
          run={async (form) => {
            const { name, legalName, address, gstin, header, footer, returnPolicy } = values(form);
            let logo = form.has('removeLogo') ? '' : settings.brand.logo;
            const file = form.get('logo');
            if (file instanceof File && file.size) {
              if (file.type !== 'image/png' || file.size > 24000) throw new Error('Choose a PNG logo up to 24 KB');
              logo = await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = () => reject(new Error('Could not read logo'));
                reader.readAsDataURL(file);
              });
            }
            if (new Set(rates.map(([k]) => k.trim())).size !== rates.length) throw new Error('Use one rate per category');
            setSettings(
              await request<SettingsData>(path, token, {
                name,
                legalName,
                address,
                gstin,
                brand: { header, footer, returnPolicy, logo },
                cessRates: Object.fromEntries(rates.filter(([, , v]) => Number(v) > 0).map(([k, , v]) => [k.trim(), Number(v)])),
                rates: Object.fromEntries(rates.map(([k, v]) => [k.trim(), Number(v)])),
                inclusive: form.has('inclusive'),
              }),
            );
            return 'Saved. Download the catalog on each counter to use these details for new sales.';
          }}
        >
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(12rem, 1fr))', gap: '0.75rem' }}>
            <label>Business name<input name="name" required maxLength={120} defaultValue={settings.name} /></label>
            <label>Legal name<input name="legalName" required maxLength={120} defaultValue={settings.legalName} /></label>
          </div>

          <label>Logo (PNG, up to 24 KB)<input type="file" name="logo" accept="image/png" /></label>
          {settings.brand.logo && <label><input name="removeLogo" type="checkbox" />Remove current logo</label>}

          <label>Receipt header<textarea name="header" maxLength={800} defaultValue={settings.brand.header} /></label>
          <label>Receipt footer<textarea name="footer" maxLength={800} defaultValue={settings.brand.footer} /></label>
          <label>Return policy<textarea name="returnPolicy" maxLength={800} defaultValue={settings.brand.returnPolicy} /></label>

          {settings.country === 'IN' && (
            <fieldset className="era-card" style={{ padding: '1rem' }}>
              <legend>GST by catalog category</legend>
              <label><input type="checkbox" name="inclusive" defaultChecked={settings.inclusive} />Catalog prices include GST and cess</label>
              {rates.map(([category, rate, cess], i) => (
                <div key={i} className="era-row" style={{ alignItems: 'end' }}>
                  <label style={{ flex: 1 }}>
                    Category
                    <input
                      required
                      maxLength={80}
                      value={category}
                      onChange={(e) => setRates(rates.map((row, n) => (n === i ? [e.target.value, rate, cess] : row)))}
                    />
                  </label>
                  <label style={{ width: '6.5rem' }}>
                    GST %
                    <input
                      type="number"
                      required
                      min={0}
                      max={100}
                      step=".01"
                      value={rate}
                      onChange={(e) => setRates(rates.map((row, n) => (n === i ? [category, e.target.value, cess] : row)))}
                    />
                  </label>
                  <label style={{ width: '6.5rem' }}>
                    Cess %
                    <input
                      type="number"
                      min={0}
                      max={1000}
                      step=".01"
                      value={cess}
                      onChange={(e) => setRates(rates.map((row, n) => (n === i ? [category, rate, e.target.value] : row)))}
                    />
                  </label>
                  <button type="button" className="btn-ghost btn-sm" onClick={() => setRates(rates.filter((_, n) => n !== i))}>
                    <Trash2 size={14} aria-hidden="true" />Remove rate
                  </button>
                </div>
              ))}
              <button type="button" className="btn-secondary btn-sm" onClick={() => setRates([...rates, ['', '', '']])}>
                <Plus size={14} aria-hidden="true" />Add category rate
              </button>
            </fieldset>
          )}

          <label>Business address<textarea name="address" maxLength={400} defaultValue={settings.address} /></label>
          <label>GSTIN (if registered)<input name="gstin" pattern="[A-Za-z0-9]{15}" maxLength={15} defaultValue={settings.gstin} /></label>
        </Action>
      </Card>

      <Card title="Thermal receipt preview" subtitle="Saved store branding">
        <article
          style={{
            background: '#ffffff',
            color: '#132822',
            border: '1px solid var(--line)',
            borderRadius: 'var(--r-sm)',
            padding: '1.25rem',
            textAlign: 'center',
            boxShadow: 'var(--shadow-sm)',
            fontSize: '0.86rem',
          }}
        >
          {settings.brand.logo && <img src={settings.brand.logo} alt="Store logo" style={{ maxWidth: '96px', marginBottom: '0.5rem' }} />}
          {settings.brand.header && <p style={{ whiteSpace: 'pre-line', margin: '0.25rem 0' }}>{settings.brand.header}</p>}
          <h4 style={{ margin: '0.35rem 0' }}>{settings.name || 'Store name'}</h4>
          {settings.legalName && settings.legalName !== settings.name && <p style={{ margin: '0.2rem 0' }}>{settings.legalName}</p>}
          {settings.address && <p style={{ whiteSpace: 'pre-line', margin: '0.25rem 0', color: '#4e655c' }}>{settings.address}</p>}
          {settings.gstin && <p style={{ margin: '0.25rem 0' }}>GSTIN <code>{settings.gstin}</code></p>}
          <hr style={{ border: 0, borderTop: '1px dashed #b0c2b5', margin: '0.85rem 0' }} />
          <p style={{ margin: 0, color: '#4e655c' }}>Sample Item &times; 1 &mdash; ₹129.00</p>
          <hr style={{ border: 0, borderTop: '1px dashed #b0c2b5', margin: '0.85rem 0' }} />
          <p style={{ margin: '0.25rem 0' }}>{settings.brand.footer || 'Thank you'}</p>
          {settings.brand.returnPolicy && <p style={{ margin: '0.25rem 0', fontSize: '0.8rem', color: '#4e655c' }}>{settings.brand.returnPolicy}</p>}
        </article>
      </Card>
    </div>
  );
}
