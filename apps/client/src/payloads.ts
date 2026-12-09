import { m0Balance, type OpKind, type PayloadKind, type TargetProfile } from '@peeringwar/sim';

/**
 * One place for what each attack and Op is called and does, for new UI (army bar, icons, toasts,
 * reveal cards). Older modules keep their own small name tables so their tested copy doesn't move;
 * those tables now cover every kind too.
 */
export interface PayloadMeta {
  name: string;
  plural: string;
  /** Hotkey card label. */
  short: string;
  /** What it does, in one line (army builder, army bar tooltip). */
  desc: string;
  /** The reveal card's "Now you can…" line. */
  nowYouCan: string;
  profile: TargetProfile;
}

export const PAYLOAD_ORDER: PayloadKind[] = ['ping', 'syn', 'amp', 'http', 'slowloris', 'frag'];
export const OP_ORDER: OpKind[] = ['portscan', 'dnsamp', 'lsa'];

export const PAYLOAD_META: Record<PayloadKind, PayloadMeta> = {
  ping: {
    name: 'Ping Flood', plural: 'Ping Floods', short: 'Ping', profile: 'any',
    desc: 'Heads for the nearest service and jams thin cables on the way.',
    nowYouCan: 'Now you can flood a network: squads of five head for the nearest service.',
  },
  syn: {
    name: 'SYN Flood', plural: 'SYN Floods', short: 'SYN', profile: 'firewall_then_any',
    desc: 'Gate breaker: five times the damage against firewalls.',
    nowYouCan: 'Now you can break a gate: SYN Floods go for firewalls first.',
  },
  amp: {
    name: 'Amplifier', plural: 'Amplifiers', short: 'Amp', profile: 'spof_link',
    desc: 'Cable breaker: parks on a cable with no backup and floods it.',
    nowYouCan: 'Now you can cut a cable: an Amplifier floods a link with no backup until it drops.',
  },
  http: {
    name: 'HTTP Flood', plural: 'HTTP Floods', short: 'HTTP', profile: 'hub_dns_storage',
    desc: 'Goes for Hubs, DNS and storage, at double damage to Hubs and DNS. Loads no cables, and Rate Limiters do it half damage.',
    nowYouCan: 'Now you can hit the services directly: HTTP Floods skip the NOC and take half damage from Rate Limiters.',
  },
  slowloris: {
    name: 'Slowloris', plural: 'Slowloris', short: 'Slow', profile: 'attach_defense',
    desc: 'Walks to the nearest IDS Sensor or Rate Limiter and holds it open: its fire rate drops 60%. Deals no damage itself.',
    nowYouCan: 'Now you can tie up a defense: a Slowloris holds a sensor open so it fires 60% slower.',
  },
  frag: {
    name: 'Frag Storm', plural: 'Frag Storms', short: 'Frag', profile: 'defense_then_any',
    desc: 'Hunts IDS Sensors and Rate Limiters. Walks through firewalls that would block it, even a swamped fail-closed gate.',
    nowYouCan: 'Now you can walk through a gate: Frag Storms ignore firewall rules and go for the defenses.',
  },
};

export interface OpMeta {
  name: string;
  short: string;
  desc: string;
  nowYouCan: string;
  /** What you click to cast it. */
  target: 'point' | 'link';
  /** Radius drawn while aiming, in tiles (point Ops). */
  radiusTiles: number;
}

const ops = m0Balance.ops;
export const OP_META: Record<OpKind, OpMeta> = {
  portscan: {
    name: 'Port Scan', short: 'Scan', target: 'point', radiusTiles: ops.portscan.radius / 1000,
    desc: 'Reveals firewall rules and fail modes within 7 tiles of where you click. Doesn’t touch anything.',
    nowYouCan: 'Now you can look before you leap: a Port Scan shows the rules on every gate in an area.',
  },
  dnsamp: {
    name: 'DNS Amp Burst', short: 'DNS Amp', target: 'point', radiusTiles: ops.dnsamp.radius / 1000,
    desc: 'Bounces off a live DNS Server: click within 3 tiles of one. 300 damage to every building within 3 tiles, and +4 Gbps on nearby cables for 6 s.',
    nowYouCan: 'Now you can reflect off their DNS: a burst hits everything near it and jams its cables for 6 s.',
  },
  lsa: {
    name: 'LSA Injection', short: 'LSA', target: 'link', radiusTiles: 0,
    desc: 'Rewrites one cable’s OSPF cost to 1 (draw traffic onto it) or 100 (push traffic off it) for 12 s. Routing redraws at once.',
    nowYouCan: 'Now you can rewrite the maze: an LSA Injection changes a cable’s cost for 12 s.',
  },
};

/** Squad housing in Gbps, as the army bar shows it ("5 Gbps"). */
export const squadGbps = (k: PayloadKind) => (m0Balance.payloads[k].housing * m0Balance.payloads[k].squad) / 1000;
