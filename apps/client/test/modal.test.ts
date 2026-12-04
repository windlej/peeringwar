import { describe, expect, it } from 'vitest';
import { ModalStack, isModalOpen, trapTarget, type ModalLayer } from '../src/ui/modal';

function layer(dismissible = true) {
  const l: ModalLayer & { closed: number } = {
    closed: 0,
    close: () => { l.closed++; },
    dismissible,
    el: () => null,
  };
  return l;
}

describe('ModalStack', () => {
  it('Escape closes only the top layer', () => {
    const s = new ModalStack();
    const army = layer();
    const help = layer();
    s.push(army);
    s.push(help);
    const act = s.keyAction('Escape');
    expect(act).toEqual({ type: 'close', layer: help });
    s.remove(help);
    expect(s.top()).toBe(army);
    expect(s.keyAction('Escape')).toEqual({ type: 'close', layer: army });
  });

  it('a non-dismissible layer swallows Escape', () => {
    const s = new ModalStack();
    s.push(layer(false));
    expect(s.keyAction('Escape')).toEqual({ type: 'swallow' });
  });

  it('traps Tab and ignores other keys; nothing when empty', () => {
    const s = new ModalStack();
    expect(s.keyAction('Escape')).toBeNull();
    expect(s.keyAction('Tab')).toBeNull();
    s.push(layer());
    expect(s.keyAction('Tab')).toEqual({ type: 'trap' });
    expect(s.keyAction(' ')).toBeNull();
    expect(s.size).toBe(1);
  });

  it('remove is idempotent and removes the right layer', () => {
    const s = new ModalStack();
    const a = layer();
    const b = layer();
    s.push(a);
    s.push(b);
    s.remove(a);
    s.remove(a);
    expect(s.size).toBe(1);
    expect(s.top()).toBe(b);
  });

  it('the global stack starts closed', () => {
    expect(isModalOpen()).toBe(false);
  });
});

describe('trapTarget', () => {
  it('wraps at both ends', () => {
    expect(trapTarget(3, 2, false)).toBe(0);
    expect(trapTarget(3, 0, true)).toBe(2);
  });
  it('lets the browser move in the middle', () => {
    expect(trapTarget(3, 1, false)).toBeNull();
    expect(trapTarget(3, 1, true)).toBeNull();
    expect(trapTarget(3, 0, false)).toBeNull();
  });
  it('pulls focus back in from outside', () => {
    expect(trapTarget(3, -1, false)).toBe(0);
    expect(trapTarget(3, -1, true)).toBe(2);
  });
  it('single focusable stays put', () => {
    expect(trapTarget(1, 0, false)).toBe(0);
    expect(trapTarget(1, 0, true)).toBe(0);
  });
  it('no focusables: nothing to pick', () => {
    expect(trapTarget(0, -1, false)).toBeNull();
  });
});
