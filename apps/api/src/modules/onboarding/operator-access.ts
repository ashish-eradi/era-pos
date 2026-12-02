import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { Pool, PoolClient } from 'pg';
import { bearer } from './shared';

type Role = 'admin' | 'support' | 'finance';

export async function platformActor(database: Pool | PoolClient, allowed: readonly Role[], authorization?: string) {
  const { rows: [actor] } = await database.query<{ id: string; name: string; role: Role; roles: Role[] }>(`
    SELECT o.id, o.name, o.role, array_prepend(o.role, o.extra_roles) AS roles
    FROM platform_sessions s JOIN platform_operators o ON o.id = s.operator_id
    WHERE s.digest = $1 AND s.expires_at > clock_timestamp() AND o.enabled
  `, [bearer(authorization)]);
  if (!actor) throw new UnauthorizedException();
  if (!actor.roles.some(role => allowed.includes(role))) throw new ForbiddenException();
  return actor;
}
