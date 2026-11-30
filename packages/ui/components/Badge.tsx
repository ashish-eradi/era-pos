import type { ReactNode } from 'react';

export type BadgeState =
  | 'synced'
  | 'ok'
  | 'pending'
  | 'low-stock'
  | 'requested'
  | 'pending_refund'
  | 'provisional'
  | 'grace'
  | 'rejected'
  | 'declined'
  | 'offline'
  | 'expired'
  | 'revoked'
  | 'info'
  | 'in_transit'
  | 'draft'
  | 'partial';

export function Badge({
  state = 'synced',
  icon,
  children,
}: {
  state?: BadgeState | string;
  icon?: ReactNode;
  children: ReactNode;
}) {
  return (
    <span className="status-pill" data-state={state}>
      {icon}
      {children}
    </span>
  );
}
