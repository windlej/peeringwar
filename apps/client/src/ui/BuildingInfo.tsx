import { useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { scaleByLevel, type NodeKind } from '@peeringwar/sim';
import { BAL, KIND_NAME, game } from '../game';
import { HEALTH_UNIT } from '../postmortem';
import { buildingIncome, sellValue, BASE_STORAGE, VAULT_STORAGE_PER_LEVEL } from '../progress';

/** One line on what each building is for. */
export const KIND_DESC: Record<NodeKind, string> = {
  noc: 'The heart of your network. If it goes dark, the attacker earns a star.',
  border: 'Where your network meets the internet, and where attackers get in. Lose every one and everything goes dark.',
  router: 'Cheap forwarding. More routers mean more paths, and more paths mean fewer weak cables.',
  firewall: 'A gate on the path. It inspects and damages traffic going through it, and its rules can block whole attack classes.',
  ids: 'A sensor that shoots attack traffic in range. It doesn’t forward traffic, so cable it to a router.',
  ratelimiter: 'An aura that slows and grinds down traffic passing nearby.',
  hub: 'Your customers. They pay the most, and they’re what attackers want to turn dark.',
  vault: `Stores uncollected revenue: +₵${VAULT_STORAGE_PER_LEVEL} storage per level. Earns nothing itself.`,
  dns: 'Every hub depends on it. If DNS goes dark, every hub goes dark with it.',
};

/** Key numbers for a building at `level`, as label/value pairs. */
export function kindStats(kind: NodeKind, level: 1 | 2 | 3 = 1): [string, string][] {
  const b = BAL.nodes[kind];
  // Health and damage share one scale (HEALTH_UNIT), the same points the raid result reports.
  const hp = Math.round(scaleByLevel(b.hp, level, BAL.rules.levelHpPct) / HEALTH_UNIT);
  const dmg = (x: number) => Math.round((scaleByLevel(x, level, BAL.rules.levelDpsPct) * 10) / HEALTH_UNIT) / 10;
  const rows: [string, string][] = [
    ['Health', hp.toLocaleString()],
    ['Cables', String(b.ports[level - 1])],
    ['Forwards traffic', b.transit ? 'Yes' : 'No'],
    ['Counts toward outage', `×${b.weight}`],
  ];
  if (kind === 'firewall') {
    const f = BAL.nodes.firewall;
    rows.push(['Inspection hit', `${dmg(f.inspectDmg)} damage to each attacker`], ['Handles', `${f.throughputPerSec[level - 1]} attackers/s`], ['Rule slots', String(f.aclSlots[level - 1])]);
  }
  if (kind === 'ids') {
    const f = BAL.nodes.ids;
    rows.push(['Range', `${f.range / 1000} tiles`], ['Shot', `${dmg(f.hitDmg)} damage every ${f.cooldownTicks / 10}s`]);
  }
  if (kind === 'ratelimiter') {
    const f = BAL.nodes.ratelimiter;
    rows.push(['Range', `${f.range / 1000} tiles`], ['Slows', `${f.slowPct}%`], ['Damage', `${dmg(f.auraDpsTick * 10)} per second`]);
  }
  if (kind === 'noc') rows.push(['Stores', `₵${BASE_STORAGE}`]);
  return rows;
}

/** Cost, income and refund lines in credits (hidden in the sandbox, where everything is free). */
export function econLine(kind: NodeKind, level: 1 | 2 | 3 = 1, placed = false): string | null {
  if (game.sandbox) return null;
  const parts: string[] = [];
  if (!placed) parts.push(game.buildCost(kind) ? `Costs ₵${game.buildCost(kind)}` : 'Free');
  const inc = buildingIncome(kind, level);
  if (inc) parts.push(`earns ₵${inc}/h`); // same "₵N/h" as the top bar and the building menu
  if (placed && kind !== 'noc') parts.push(`sells for ₵${sellValue(kind, level)}`);
  return parts.join(' · ');
}

export function KindCard({ kind, level = 1, footer }: { kind: NodeKind; level?: 1 | 2 | 3; footer?: ReactNode }) {
  const econ = econLine(kind, level);
  return (
    <>
      <b className="hc-title">{KIND_NAME[kind]}</b>
      <p className="hc-desc">{KIND_DESC[kind]}</p>
      <dl className="hc-stats">
        {kindStats(kind, level).map(([k, v]) => (
          <div key={k}><dt>{k}</dt><dd>{v}</dd></div>
        ))}
      </dl>
      {econ && <p className="hc-econ">{econ}</p>}
      {footer}
    </>
  );
}

/** A card pinned beside `anchor` (to its right, kept on screen). */
export function HoverCard({ anchor, children }: { anchor: DOMRect; children: ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [top, setTop] = useState(anchor.top);
  useLayoutEffect(() => {
    const h = ref.current?.offsetHeight ?? 0;
    setTop(Math.max(8, Math.min(anchor.top, window.innerHeight - h - 8)));
  }, [anchor]);
  return (
    <div ref={ref} className="hovercard" role="tooltip" style={{ left: anchor.right + 10, top }}>
      {children}
    </div>
  );
}
