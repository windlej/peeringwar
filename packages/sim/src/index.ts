import type { Balance } from './balance';
import { hashState } from './hash';
import { createRaid, indexInputs, raidResult, step, type SimState } from './sim';
import type { Input, RaidResult, RaidSetup } from './types';

export * from './types';
export * from './math';
export { loadBalance, m0Balance, BalanceSchema, type Balance } from './balance';
export { buildWorld, linkGeometry, nodeCenter, CLASS_CODE, type World, type WorldLink } from './world';
export { computeReach, computeSpofs, computeSpofsBruteForce } from './routing';
export { validateLayout } from './validate';
export {
  SIM_VERSION,
  createRaid,
  armyHousing,
  opCharges,
  usesExtensions,
  step,
  raidResult,
  computeOutageBp,
  unitXY,
  nextHops,
  distRow,
  chooseTarget,
  destroyForPreview,
  indexInputs,
  type SimState,
} from './sim';
export { previewChain, previewPaths, previewProfile, withLinkCost, PREVIEW_PROFILES, ALL_PROFILES, type ChainStep, type PreviewPath } from './preview';
export { hashState, serializeState } from './hash';

/** Run a whole raid headlessly (replays, golden tests, future server). */
export function runToEnd(
  setup: RaidSetup,
  inputs: Input[],
  bal: Balance,
): { final: SimState; result: RaidResult; hash: string } {
  const s = createRaid(setup, bal);
  const byTick = indexInputs(inputs);
  while (!s.ended) step(s, byTick.get(s.tick) ?? []);
  return { final: s, result: raidResult(s), hash: hashState(s) };
}
export { PRESETS } from './content/presets';
export { CAMPAIGN, BONUS, ALL_NETWORKS, findNetwork, CHAPTER_STARS_TO_ADVANCE, type CampaignNetwork } from './content/campaign';
