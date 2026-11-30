import type { ReactNode } from 'react';

export function Card({
  title,
  subtitle,
  actions,
  children,
  className = '',
}: {
  title?: ReactNode;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={`era-card ${className}`.trim()}>
      {(title || actions) && (
        <header className="era-card-header">
          <div>
            {title && <h3>{title}</h3>}
            {subtitle && <p style={{ margin: '0.2rem 0 0', color: 'var(--muted)', fontSize: '0.88rem' }}>{subtitle}</p>}
          </div>
          {actions && <div className="era-row">{actions}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

export function KpiCard({
  label,
  value,
  hint,
  accent = false,
  onClick,
}: {
  label: string;
  value: ReactNode;
  hint?: ReactNode;
  accent?: boolean;
  onClick?: () => void;
}) {
  if (onClick) {
    return (
      <button type="button" className={accent ? 'sales-metric' : 'metric'} onClick={onClick}>
        <span>{label}</span>
        <strong>{value}</strong>
        {hint && <span>{hint}</span>}
      </button>
    );
  }
  return (
    <div className={accent ? 'sales-metric' : 'metric'}>
      <span>{label}</span>
      <strong>{value}</strong>
      {hint && <span style={{ color: accent ? 'rgba(255,255,255,0.78)' : 'var(--muted)', fontSize: '0.85rem' }}>{hint}</span>}
    </div>
  );
}
