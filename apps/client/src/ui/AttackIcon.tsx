import type { OpKind, PayloadKind } from '@peeringwar/sim';

export type AttackKind = PayloadKind | OpKind;

/**
 * Attacker tints: cold light only ("Lights on", D24). Amber is the defender's; never use it here.
 * Shape carries identity; the tint only supports it.
 */
export const ATTACK_TINT: Record<AttackKind, string> = {
  ping: '#a8dcff', // ice
  syn: '#e8f7ff', // cyan-white
  amp: '#dffaff', // hot white-cyan
  http: '#c6efff', // pale cyan
  frag: '#d8f4ff', // bright ice
  slowloris: '#7fb2d9', // dim ice
  portscan: '#f2f5fa', // soft white
  dnsamp: '#8f9dff', // violet-blue
  lsa: '#b9b2ff', // pale violet
};

/** Pixi colour of the same tint. */
export const attackTint = (k: AttackKind) => parseInt(ATTACK_TINT[k].slice(1), 16);

/**
 * Line art on a 24×24 grid, rounded caps, in the Glyph style. `fill` marks the shapes that the
 * filled variant fills; everything else is stroked in both variants.
 */
function art(kind: AttackKind, filled: boolean) {
  const f = filled ? 'currentColor' : 'none';
  switch (kind) {
    case 'ping': // a cluster of radar dots with a ping ring
      return (
        <>
          <circle cx="9" cy="14" r="2.2" fill={f} />
          <circle cx="14.5" cy="10.5" r="2.2" fill={f} />
          <circle cx="15" cy="16.5" r="1.8" fill={f} />
          <circle cx="8.5" cy="8.5" r="1.4" fill={f} />
          <path d="M3.5 12a8.5 8.5 0 0 1 8.5-8.5M20.5 12a8.5 8.5 0 0 1-8.5 8.5" />
        </>
      );
    case 'syn': // three interlocking handshake arcs: SYN → SYN-ACK → ACK
      return (
        <>
          <path d="M3 13a4.5 4.5 0 0 1 9 0" />
          <path d="M7.5 11a4.5 4.5 0 0 0 9 0" />
          <path d="M12 13a4.5 4.5 0 0 1 9 0" />
          <circle cx="3" cy="13" r="1.3" fill={f} />
          <circle cx="21" cy="13" r="1.3" fill={f} />
        </>
      );
    case 'amp': // a lightning bolt across one thick line
      return (
        <>
          <path d="M2.5 13.5h19" strokeWidth="3" />
          <path d="M13.5 2.5 8 12.5h4.5l-2 9 6.5-11h-4.5l2.5-8z" fill={f} />
        </>
      );
    case 'http': // angle brackets around stacked request bars
      return (
        <>
          <path d="M6 6 2.5 12 6 18M18 6l3.5 6-3.5 6" />
          <path d="M8.5 8h7M8.5 12h7M8.5 16h5" strokeWidth="2.2" />
        </>
      );
    case 'frag': // a packet split into scattered shards
      return (
        <>
          <path d="M4 5h6l-1.5 5H4z" fill={f} />
          <path d="M12.5 4H19v5.5l-5 .5z" fill={f} />
          <path d="M5 13.5h5l1 6.5H5z" fill={f} />
          <path d="M14 13l6 1v6h-5z" fill={f} />
        </>
      );
    case 'slowloris': // three long thin lines with a slow trailing dot
      return (
        <>
          <path d="M3 7h15M3 12h12M3 17h9" strokeWidth="1.4" />
          <circle cx="16.5" cy="17" r="2.2" fill={f} />
          <circle cx="20.5" cy="17" r="0.9" fill="currentColor" stroke="none" opacity="0.6" />
        </>
      );
    case 'portscan': // a magnifier over a dashed route
      return (
        <>
          <path d="M2.5 20.5 7 16M16 7l5.5-5" strokeDasharray="2 2.5" />
          <circle cx="11" cy="11" r="5.5" fill={filled ? 'currentColor' : 'none'} fillOpacity={filled ? 0.25 : 0} />
          <path d="M15 15l5.5 5.5" strokeWidth="2.6" />
        </>
      );
    case 'dnsamp': // an arrow bouncing off a circle, with expanding rings
      return (
        <>
          <circle cx="15" cy="12" r="2.8" fill={f} />
          <path d="M2.5 4.5 11.5 11 2.5 18.5" />
          <path d="M4.5 18.6 2.5 18.5l.6-2" />
          <path d="M19.5 7.5a6.5 6.5 0 0 1 0 9M21.5 5a9.5 9.5 0 0 1 0 14" strokeWidth="1.4" />
        </>
      );
    case 'lsa': // two route arrows, one bent and redirected
      return (
        <>
          <path d="M3 7h16M16 4l3 3-3 3" />
          <path d="M3 14h6.5l4 5.5H20" strokeDasharray={filled ? undefined : '0'} />
          <path d="M17.5 17l2.5 2.5-2.5 2.5" />
          <circle cx="9.5" cy="14" r="1.6" fill={f} />
        </>
      );
  }
}

/**
 * One SVG per attack and Op, readable at 20–48 px. `variant="filled"` for selected/primary uses,
 * `"outline"` for lists. Decorative by default (the visible label names the attack); pass `title`
 * when the icon stands alone.
 */
export function AttackIcon({ kind, size = 24, variant = 'outline', title, className }: {
  kind: AttackKind;
  size?: number;
  variant?: 'filled' | 'outline';
  title?: string;
  className?: string;
}) {
  return (
    <svg
      className={`attack-icon ${className ?? ''}`}
      data-kind={kind}
      viewBox="0 0 24 24"
      width={size}
      height={size}
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      style={{ color: ATTACK_TINT[kind] }}
      role={title ? 'img' : undefined}
      aria-hidden={title ? undefined : true}
      aria-label={title}
    >
      {title && <title>{title}</title>}
      {art(kind, variant === 'filled')}
    </svg>
  );
}
