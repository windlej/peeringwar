/**
 * The global attack feed on Home. There is no server yet, so this is simulated: a seeded generator
 * turns wall-clock time into a steady stream of made-up raids between made-up networks. Everyone
 * who opens the page at the same moment sees the same feed. M1 swaps this for the real event stream.
 */

export interface FeedEntry {
  id: number; // the time slot it belongs to
  at: number;
  attacker: string;
  defender: string;
  tactic: string;
  stars: number;
  outagePct: number;
}

const SLOT_MS = 7000; // a new raid somewhere every ~7 s

// Invented network names (no real operators). Paired with private-range ASNs.
const NAMES = [
  'Lowtide Fiber', 'Copperhead Net', 'Saltmarsh ISP', 'Kestrel Backbone', 'Halfmoon Wireless', 'Gridlock Carrier',
  'Quietwater Labs', 'Ember Peering', 'Foxglove Telecom', 'Driftwood Access', 'Ninebit Transit', 'Paper Lantern Net',
  'Owl Hollow Broadband', 'Rustbelt Metro', 'Glasshouse Fiber', 'Tin Can Telephony', 'Blue Hour Networks', 'Moth & Lamp ISP',
  'Static Orchard', 'Basement Datacenter', 'Long Wire Co-op', 'Northern Relay', 'Pinecone Peering', 'Dead Air Labs',
];
const TACTICS = [
  'Ping swarm', 'Paced Pings', 'Pincer from two borders', 'SYN, then Pings', 'Amplifier on a weak cable',
  'Amplifiers, then Pings', 'Every-border rush', 'SYN through the firewall', 'Slow bleed', 'DNS snipe',
];

function rng(seed: number) {
  let s = seed >>> 0 || 1;
  return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296);
}
const pick = <T,>(R: () => number, xs: T[]) => xs[Math.floor(R() * xs.length)];
const asn = (R: () => number) => 64512 + Math.floor(R() * 1000);

function entryFor(slot: number): FeedEntry {
  const R = rng(slot * 2654435761);
  R();
  const a = pick(R, NAMES);
  let d = pick(R, NAMES);
  if (d === a) d = NAMES[(NAMES.indexOf(a) + 7) % NAMES.length];
  // Most raids land something; full blackouts are rare.
  const roll = R();
  const stars = roll < 0.22 ? 0 : roll < 0.62 ? 1 : roll < 0.9 ? 2 : 3;
  const outagePct = stars === 0 ? Math.floor(R() * 40) : stars === 3 ? 100 : 50 + Math.floor(R() * (stars === 2 ? 45 : 30));
  return {
    id: slot,
    at: slot * SLOT_MS + Math.floor(R() * SLOT_MS * 0.6),
    attacker: `AS${asn(R)} ${a}`,
    defender: `AS${asn(R)} ${d}`,
    tactic: pick(R, TACTICS),
    stars,
    outagePct,
  };
}

/** The `n` most recent raids as of `now`, newest first. */
export function globalFeed(now: number, n = 8): FeedEntry[] {
  const slot = Math.floor(now / SLOT_MS);
  const out: FeedEntry[] = [];
  for (let s = slot; out.length < n; s--) {
    const e = entryFor(s);
    if (e.at <= now) out.push(e);
  }
  return out;
}

/** Simulated "raids in the last hour" headline number, drifting slowly. */
export function raidsLastHour(now: number) {
  return Math.round(3600_000 / SLOT_MS + 40 * Math.sin(now / 900_000));
}
