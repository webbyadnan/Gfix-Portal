export interface UserRoleInfo {
  role?: string | null;
  isCoLeader?: boolean | null;
  isOM?: boolean | null;
  isSubOM?: boolean | null;
  isSupportAgent?: boolean | null;
}

/**
 * Text label for a role. Co-Leader is stored as `role: 'TEAM'` +
 * `isCoLeader: true` (see schema User.isCoLeader), so every surface that
 * prints a role must project the flag back — otherwise Co-Leaders read as
 * plain TEAM members.
 */
export function roleLabel(user?: UserRoleInfo | null): string {
  const role = user?.role ?? null;
  if (user?.isCoLeader && (!role || role === 'TEAM')) return 'Co-Leader';
  return role ?? 'Member';
}
