// Randomness that runs both on the server and on a phone.
// Node has a secure generator built in; React Native may not, and falls back to Math.random.
const secure = (globalThis as { crypto?: { getRandomValues?(a: Uint32Array): unknown } }).crypto;

/** A whole number from 0 to max - 1, each equally likely. */
export function randomInt(max: number): number {
  if (!secure?.getRandomValues) return Math.floor(Math.random() * max);
  const limit = Math.floor(0x100000000 / max) * max; // reject the uneven tail
  const a = new Uint32Array(1);
  do secure.getRandomValues(a); while (a[0] >= limit);
  return a[0] % max;
}

/** Labels a round; it only has to be unique, not secret. */
export function randomUUID(): string {
  return 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => randomInt(16).toString(16));
}
