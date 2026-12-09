/**
 * Player-facing words for progression and the economy, in one place so no two screens disagree.
 * Pure: reads only the profile/layout passed in and the frozen balance data.
 *
 * Star model (clarity pass decision 1): two different counts, always labelled so they can't be
 * mistaken for each other: stars NEEDED for the next Core ("3 of 5★ needed for Core 2", the gate,
 * capped at 5) and stars EARNED in the chapter ("3 of 9★ earned in Home Lab", 3 per network).
 * Home and The Map both use chapterProgress(); the top bar shows lifetime stars, labelled as a total. Units (decision 4): armies are counted in squads, "4 squads (20 Pings)".
 */
import { BONUS, m0Balance, scaleByLevel, type CampaignNetwork, type Layout, type PayloadKind } from '@peeringwar/sim';
import { fmtDamage, HEALTH_UNIT } from './postmortem';
import { REPEAT_STAR_PCT, chapter, chapterStars, coreDef, starsToAdvance, type CoreDef, type CoreLevel, type Profile } from './progress';

// ------------------------------------------------------------ stars toward the next Core

export interface ChapterProgress {
  /** Chapter stars counted toward the gate, capped at `need` (0 of 5 … 5 of 5). */
  have: number;
  /** Stars this chapter needs to open the next Core (0 for Core 5, the top). */
  need: number;
  /** All stars earned on this chapter's networks, uncapped (for "x/3 per card" sums). */
  earned: number;
  /** True once the star part of the gate is met. */
  done: boolean;
  /** Most stars this chapter can give: 3 per network. */
  max: number;
  /** The gate: "3 of 5★ needed for Core 2" (or "Core 5 is the top Core"). */
  text: string;
  /** The chapter's own tally: "3 of 9★ earned in Home Lab". Never the gate. */
  earnedText: string;
}

export function chapterProgress(p: Profile, core: CoreLevel = p.core): ChapterProgress {
  const earned = chapterStars(p, core);
  const need = starsToAdvance(core);
  const max = 3 * chapter(core).length;
  const earnedText = `${earned} of ${max}★ earned in ${coreDef(core).title}`;
  if (!need) return { have: earned, need: 0, earned, max, done: true, text: `Core ${core} is the top Core`, earnedText };
  const have = Math.min(earned, need);
  return { have, need, earned, max, done: have >= need, text: `${have} of ${need}★ needed for Core ${core + 1}`, earnedText };
}

/**
 * The Map's line for chapter `c`: what the chapter has given ("3 of 9★ earned in Home Lab") and,
 * separately labelled, the same gate Home shows ("3 of 5★ needed for Core 2 · 2 more to go").
 */
export function chapterMeta(p: Profile, c: CoreLevel): string {
  const cp = chapterProgress(p, c);
  if (!cp.need) return cp.earnedText;
  if (p.core > c) return `${cp.earnedText} · Core ${c + 1} unlocked`;
  if (cp.done) return `${cp.earnedText} · ${cp.text} · stars done: upgrade on Home`;
  return `${cp.earnedText} · ${cp.text} · ${cp.need - cp.have} more to go`;
}

/** "Core 2 unlocks at 5★ + ₵250", written once per screen. Empty at Core 5. */
export function coreGateText(p: Pick<Profile, 'core'>, core: CoreLevel = p.core): string {
  if (core >= 5) return '';
  const next = (core + 1) as CoreLevel;
  return `Core ${next} unlocks at ${starsToAdvance(core)}★ + ₵${coreDef(next).upgradeCost}`;
}

/** Lifetime stars for the top bar, with its accessible explanation. */
export function totalStarsLabel(total: number): { text: string; aria: string } {
  return {
    text: `${total} total`,
    aria: `${total} star${total === 1 ? '' : 's'} earned in total, across every network on the Map`,
  };
}

// ------------------------------------------------------------ economy

/** Income chip: "+₵32/h · holds ₵150" (the cap is storage, not a fraction of anything). */
export function incomeLabel(rate: number, cap: number): { text: string; aria: string } {
  return {
    text: `+₵${rate}/h · holds ₵${cap}`,
    aria: `Income ₵${rate} per hour; storage holds up to ₵${cap}`,
  };
}

/** Credits for the stars of one campaign clear, mirroring game.award(): new stars full, repeats REPEAT_STAR_PCT. */
export function clearPayout(core: CoreLevel, stars: number, prevBest: number): number {
  const per = coreDef(core).starCredits;
  const fresh = Math.max(0, stars - prevBest);
  return fresh * per + Math.floor(((stars - fresh) * per * REPEAT_STAR_PCT) / 100);
}

/** What `stars` already-earned stars pay on a replay (e.g. Core 1: 3★ → ₵27). */
export function repeatPayout(core: CoreLevel, stars: number): number {
  return clearPayout(core, stars, 3);
}

/** For a card or result: "Replay pays ₵9 per star" once cleared; new stars pay full. */
export function payoutHint(core: CoreLevel, best: number): string {
  const per = coreDef(core).starCredits;
  const rep = repeatPayout(core, 1);
  if (best >= 3) return `Replay pays ₵${rep} per star`;
  if (best === 0) return `Each star pays ₵${per}`;
  return `New stars pay ₵${per}; repeats ₵${rep}`;
}

// ------------------------------------------------------------ squads and units

const UNIT: Record<PayloadKind, [string, string]> = {
  ping: ['Ping', 'Pings'],
  syn: ['SYN Flood', 'SYN Floods'],
  amp: ['Amplifier', 'Amplifiers'],
  http: ['HTTP Flood', 'HTTP Floods'],
  slowloris: ['Slowloris', 'Slowloris'],
  frag: ['Frag Storm', 'Frag Storms'],
};

/** Units per squad from the balance data (Ping 5, SYN 1, Amplifier 1). */
export const squadSize = (kind: PayloadKind) => m0Balance.payloads[kind].squad;

/** The sim counts units (stats.deployed); players send squads. */
export const unitsToSquads = (kind: PayloadKind, units: number) => Math.ceil(units / squadSize(kind));

/** "20 Pings", "1 SYN Flood". */
export function unitsLabel(kind: PayloadKind, units: number): string {
  return `${units} ${UNIT[kind][units === 1 ? 0 : 1]}`;
}

/** "4 squads (20 Pings)"; single-unit payloads read "3 SYN Floods". */
export function squadsLabel(kind: PayloadKind, squads: number): string {
  if (squadSize(kind) === 1) return unitsLabel(kind, squads);
  return `${squads} squad${squads === 1 ? '' : 's'} (${unitsLabel(kind, squads * squadSize(kind))})`;
}

// ------------------------------------------------------------ damage with a scale

/** The NOC's health on `layout` (its level counted), or level 1 when there is none. */
export function nocHealth(layout?: Layout): number {
  const lvl = layout?.nodes.find((n) => n.kind === 'noc')?.level ?? 1;
  return scaleByLevel(m0Balance.nodes.noc.hp, lvl, m0Balance.rules.levelHpPct);
}

/**
 * Damage in the same health points building cards show, with a yardstick players know:
 * "7,300 damage (1.8× the NOC's health)" — the NOC has 4,000 health at level 1.
 */
export function fmtImpact(dmg: number, layout?: Layout): string {
  const base = `${fmtDamage(dmg)} damage`;
  const noc = nocHealth(layout);
  if (dmg <= 0 || !noc) return base;
  const r = dmg / noc;
  const scale = r >= 1 ? `${r >= 10 ? Math.round(r) : r.toFixed(1)}× the NOC's health` : `${Math.max(1, Math.round(r * 100))}% of the NOC's health`;
  return `${base} (${scale})`;
}

/** A Ping's health in display points (60), for "damage dealt" titles. */
export const pingHealth = () => Math.round(m0Balance.payloads.ping.hp / HEALTH_UNIT);

// ------------------------------------------------------------ bonus networks and the Core reveal

/** The Map's note under a chapter's bonus networks: they pay, but they don't open the next Core. */
export function bonusNote(core: CoreLevel): string {
  return core < 5
    ? `Bonus networks: stars pay credits but don’t count toward Core ${core + 1}.`
    : 'Bonus networks: stars pay credits but don’t count toward a Core upgrade.';
}

type Unlock = CoreDef['unlocks'][number];

/**
 * The network that teaches an unlock, for the Core reveal: for an attack or Op, the bonus network
 * built to teach it (its `teaches`), if there is one; otherwise the new Core's first chapter network.
 */
export function unlockLesson(u: Pick<Unlock, 'attack'>, core: CoreLevel, bonus: readonly CampaignNetwork[] = BONUS): CampaignNetwork {
  const k = u.attack;
  const taught = k ? bonus.find((n) => n.core <= core && n.teaches?.includes(k)) : undefined;
  return taught ?? chapter(core)[0];
}
