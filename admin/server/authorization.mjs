// Server-side policy. Call only with identity claims verified by the staff
// identity provider and a staff record loaded from the server's directory.
const grants = new Map([
  ['Super Administrator', ['overview:read', 'staff:read', 'staff:manage', 'security:manage', 'audit:read']],
  ['Administrator', ['overview:read', 'operations:coordinate']],
  ['Membership Manager', ['overview:read', 'members:read', 'membership:manage', 'sponsorship:assign', 'privacy:receive']],
  ['Financial Manager', ['overview:read', 'subscriptions:read', 'donations:read', 'finance:reconcile', 'receipts:manage']],
  ['Content Manager', ['overview:read', 'guide-resources:manage', 'guide-policies:draft']],
  ['Volunteer Coordinator', ['overview:read', 'events:manage', 'attendance:manage', 'volunteers:assign']],
]);

const recentMfaRequired = new Set(['staff:manage', 'security:manage', 'finance:reconcile', 'receipts:manage']);
const fifteenMinutesMs = 15 * 60 * 1000;

export function staffAccess(identity, staff, permission, now = Date.now()) {
  if (!identity) return 401;
  if (!staff || staff.active !== true || !identity.issuer || !identity.subject ||
      identity.issuer !== staff.issuer || identity.subject !== staff.subject ||
      !Number.isFinite(identity.expiresAt) || identity.expiresAt <= now ||
      !Number.isFinite(identity.mfaAt) || identity.mfaAt > now) return 403;

  if (!grants.get(staff.role)?.includes(permission)) return 403;
  if (recentMfaRequired.has(permission) && now - identity.mfaAt > fifteenMinutesMs) return 403;
  return 200;
}
