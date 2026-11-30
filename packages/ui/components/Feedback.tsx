import type { ReactNode } from 'react';

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty-state">
      {icon}
      <strong style={{ color: 'var(--ink)' }}>{title}</strong>
      {description && <span style={{ fontSize: '0.9rem', maxWidth: '34ch' }}>{description}</span>}
      {action}
    </div>
  );
}

export function SkeletonBlock({ label = 'Loading…' }: { label?: string }) {
  return (
    <div className="loading-skeleton" role="status">
      {label}
    </div>
  );
}

export function AlertBanner({
  tone = 'err',
  children,
}: {
  tone?: 'err' | 'warn' | 'info' | 'ok';
  children: ReactNode;
}) {
  return (
    <div className="era-alert" data-tone={tone} role={tone === 'err' ? 'alert' : 'status'}>
      {children}
    </div>
  );
}

export function SegmentedTabs<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  label: string;
  options: ReadonlyArray<{ value: T; label: ReactNode }>;
  value: T;
  onChange: (next: T) => void;
}) {
  return (
    <div className="era-seg-tabs" role="tablist" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="tab"
          aria-selected={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
