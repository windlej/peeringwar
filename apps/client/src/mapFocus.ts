/**
 * A one-shot request to open a Map network's army builder, for screens that can't reach App's
 * army-builder state directly (the Core reveal's "Try it"). The Map takes it on mount, scrolls to
 * the card, and opens it the same way a click does.
 */
let pending: string | null = null;

export function requestNetwork(key: string) {
  pending = key;
}

export function takeRequestedNetwork(): string | null {
  const k = pending;
  pending = null;
  return k;
}
