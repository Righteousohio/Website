import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staffAccess } from './authorization.mjs';

const now = 1_000_000;
const identity = { issuer: 'https://issuer.example/', subject: 'fictional-staff', expiresAt: now + 1000, mfaAt: now - 1000 };
const staff = { issuer: identity.issuer, subject: identity.subject, active: true, role: 'Membership Manager' };
const access = (claims, record, scope) => staffAccess(claims, record, scope, now);

test('requires a current, matching identity with MFA and an active staff record', () => {
  assert.equal(access(null, staff, 'members:read'), 401);
  assert.equal(access(identity, null, 'members:read'), 403);
  assert.equal(access(identity, { ...staff, active: false }, 'members:read'), 403);
  assert.equal(access({ ...identity, issuer: 'https://other.example/' }, staff, 'members:read'), 403);
  assert.equal(access({ ...identity, subject: 'another-account' }, staff, 'members:read'), 403);
  assert.equal(access({ ...identity, expiresAt: now }, staff, 'members:read'), 403);
  assert.equal(access({ ...identity, mfaAt: undefined }, staff, 'members:read'), 403);
  assert.equal(access({ ...identity, mfaAt: now + 1000 }, staff, 'members:read'), 403);
  assert.equal(access(identity, staff, 'members:read'), 200);
});

test('keeps financial, member, and security scopes separate', () => {
  const finance = { ...staff, role: 'Financial Manager' };
  const admin = { ...staff, role: 'Super Administrator' };
  assert.equal(access(identity, staff, 'donations:read'), 403);
  assert.equal(access(identity, finance, 'donations:read'), 200);
  assert.equal(access(identity, finance, 'members:read'), 403);
  assert.equal(access(identity, admin, 'staff:manage'), 200);
  assert.equal(access(identity, admin, 'members:read'), 403);
  assert.equal(access(identity, admin, 'guide-transcripts:read'), 403);
  assert.equal(access(identity, staff, 'members:export'), 403);
});

test('requires recent MFA for sensitive grants and rejects unknown roles', () => {
  const admin = { ...staff, role: 'Super Administrator' };
  assert.equal(access({ ...identity, mfaAt: now - 16 * 60 * 1000 }, admin, 'staff:manage'), 403);
  assert.equal(access(identity, { ...staff, role: 'Unknown' }, 'overview:read'), 403);
});
