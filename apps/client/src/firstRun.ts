import { coreDef, nextNetwork, upgradeBlock, type CoreLevel, type Profile } from './progress';

/**
 * The one thing Home asks the player to do next (pure: reads the profile only).
 * Raiding the next Map network is the default; climbing a Core takes over once stars and credits are in hand.
 * The Map stays reachable as a quiet secondary link.
 */
export type NextAction =
  | { kind: 'attack'; key: string; label: string; why: string; first: boolean }
  | { kind: 'upgrade'; level: CoreLevel; label: string; why: string; first: false };

export function nextAction(p: Profile): NextAction {
  if (p.core < 5 && upgradeBlock(p) === null) {
    const next = coreDef((p.core + 1) as CoreLevel);
    return {
      kind: 'upgrade', level: next.level, first: false,
      label: `Upgrade to Core ${next.level}`,
      why: `Stars done and ₵${next.upgradeCost} in hand. Core ${next.level} adds ${next.unlocks[0].name}.`,
    };
  }
  const target = nextNetwork(p);
  const first = p.raidsPlayed === 0 && Object.keys(p.best).length === 0;
  const best = p.best[target.key] ?? 0;
  const why = first
    ? `Your first raid. ${target.idea}`
    : best === 0
      ? `Not cleared yet. ${target.idea}`
      : best < 3
        ? `${best} of 3★ so far. ${target.idea}`
        : `Every network open to you has 3★. Play again for practice.`;
  return { kind: 'attack', key: target.key, label: `Attack: ${target.name}`, why, first };
}
