import test from 'node:test';
import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import { decryptSecret, encryptSecret, generateToken, hashToken, last4, safeEqual } from '../src/lib/crypto.ts';

process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');

test('chiffrement aller-retour', () => {
  const secret = 'sk_live_super_secret_123456';
  const enc = encryptSecret(secret);
  assert.notEqual(enc, secret);
  assert.ok(!enc.includes('super_secret'));
  assert.equal(decryptSecret(enc), secret);
});

test('deux chiffrements du même texte diffèrent (IV aléatoire)', () => {
  assert.notEqual(encryptSecret('abc'), encryptSecret('abc'));
});

test('donnée altérée => déchiffrement refusé (GCM authentifié)', () => {
  const parts = encryptSecret('hello').split('.');
  parts[3] = Buffer.from('tampered').toString('base64url');
  assert.throws(() => decryptSecret(parts.join('.')));
});

test('mauvaise clé => déchiffrement refusé', () => {
  const enc = encryptSecret('hello');
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
  assert.throws(() => decryptSecret(enc));
});

test('clé de longueur invalide refusée', () => {
  process.env.APP_ENCRYPTION_KEY = Buffer.from('trop-courte').toString('base64');
  assert.throws(() => encryptSecret('x'), /32 bytes/);
  process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
});

test('jetons : aléatoires, hash stable, comparaison sûre', () => {
  const a = generateToken();
  const b = generateToken();
  assert.notEqual(a, b);
  assert.equal(hashToken(a), hashToken(a));
  assert.notEqual(hashToken(a), hashToken(b));
  assert.equal(safeEqual('x', 'x'), true);
  assert.equal(safeEqual('x', 'y'), false);
  assert.equal(safeEqual('x', 'xx'), false);
  assert.equal(last4('abcdef1234'), '1234');
});
