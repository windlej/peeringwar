import type { Icon } from '../progress';
import { AttackIcon, type AttackKind } from './AttackIcon';

/**
 * Small line icons for unlock lists. Neutral ink; colour stays with the network. An unlock that
 * is an attack or Op (`attack` on the unlock entry) shows that attack's own icon instead.
 */
export function Glyph({ icon, attack }: { icon: Icon; attack?: AttackKind }) {
  if (attack) {
    return (
      <span className="glyph glyph-attack" aria-hidden="true">
        <AttackIcon kind={attack} size={18} />
      </span>
    );
  }
  const d: Record<Icon, JSX.Element> = {
    payload: <><circle cx="4" cy="8" r="1.6" /><circle cx="8.5" cy="5" r="1.6" /><circle cx="8.5" cy="11" r="1.6" /><path d="M11 8h3" /></>,
    cable: <path d="M2 12C6 12 6 4 14 4" />,
    route: <><circle cx="4" cy="4" r="2" /><circle cx="12" cy="12" r="2" /><path d="M5.5 5.5l5 5" /></>,
    building: <rect x="3" y="3" width="10" height="10" rx="3" />,
    rule: <><rect x="6.5" y="2" width="3" height="12" rx="1.5" /><path d="M2 8h3M11 8h3" /></>,
    level: <path d="M3 12l5-5 5 5M3 8l5-5 5 5" />,
    gate: <><rect x="6.5" y="2" width="3" height="12" rx="1.5" /><path d="M12 5l2 3-2 3" /></>,
  };
  return (
    <span className="glyph" aria-hidden="true">
      <svg viewBox="0 0 16 16">{d[icon]}</svg>
    </span>
  );
}
