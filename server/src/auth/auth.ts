// Anonymous guest accounts: a random bearer token, stored only as a hash.
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { Store } from '../db/store';

export const hashToken = (t: string) => createHash('sha256').update(t).digest('hex');

export async function createGuest(store: Store, name: string, avatar: number) {
  const token = randomBytes(32).toString('base64url');
  const id = randomUUID();
  await store.createUser({ id, tokenHash: hashToken(token), name, avatar });
  return { playerId: id, token };
}

export async function authenticate(store: Store, token: unknown) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  return store.findUserByTokenHash(hashToken(token));
}
