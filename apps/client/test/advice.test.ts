import { describe, expect, it } from 'vitest';
import { CAMPAIGN, SIM_VERSION, createRaid, m0Balance, type SimState } from '@peeringwar/sim';
import { adviceFor, type AdviceKind } from '../src/advice';

const ALL: AdviceKind[] = ['ping', 'syn', 'amp', 'http', 'slowloris', 'frag', 'portscan', 'dnsamp', 'lsa'];
const raid = (key: string): SimState => {
  const net = CAMPAIGN.find((c) => c.key === key)!;
  return createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout: net.layout, army: { ping: 1 }, seed: 1 }, m0Balance);
};
const at = (s: SimState, id: number) => s.world.idx.get(id)!;

describe('adviceFor: why pick it here, from live state', () => {
  it('says when there is nothing for an attack to do', () => {
    const s = raid('porch'); // no firewalls, no defenses
    expect(adviceFor(s, 'syn')).toEqual({ text: 'Nothing to break for SYN here: no firewalls standing', useful: false });
    expect(adviceFor(s, 'slowloris')).toEqual({ text: 'Nothing for Slowloris to hold here: no IDS Sensors or Rate Limiters standing', useful: false });
    expect(adviceFor(s, 'portscan').useful).toBe(false);
  });

  it('names the gate that is the only way in', () => {
    expect(adviceFor(raid('closed'), 'syn').text).toBe('SYN first: Firewall 20 is the only way in');
  });

  it('names the cable with no backup, and how much is behind it', () => {
    expect(adviceFor(raid('closed'), 'amp').text).toBe('Amplifier: the Border Router 2–Firewall 20 cable has no backup; 81% of the network is behind it');
  });

  it('names the Rate Limiter on the routes to the Hubs for HTTP', () => {
    expect(adviceFor(raid('star'), 'http').text).toBe('HTTP Flood: Rate Limiter 32 covers the routes to the Hubs, and it does half damage to HTTP');
  });

  it('names a sensor that covers every way in for Slowloris', () => {
    expect(adviceFor(raid('watch'), 'slowloris').text).toBe('Slowloris: IDS Sensor 30 covers every way in; hold it open');
  });

  it('Slowloris follows the defense that is stopping your squads', () => {
    const s = raid('watch');
    s.stats.defKills[at(s, 31)] = 3;
    expect(adviceFor(s, 'slowloris').text).toBe('Slowloris: IDS Sensor 31 has stopped 3 squads; hold it open');
  });

  it('never says a hidden firewall rule; says it once the gate is revealed', () => {
    for (const net of CAMPAIGN) {
      const s = raid(net.key);
      for (const k of ALL) expect(adviceFor(s, k).text).not.toMatch(/denies/);
    }
    const s = raid('closed');
    expect(adviceFor(s, 'portscan').text).toBe('Port Scan: Firewall 20’s rules are still hidden');
    s.nodes[at(s, 20)].revealed = true;
    expect(adviceFor(s, 'ping').text).toBe('Ping: Firewall 20 denies Volumetric; open it with a SYN Flood first');
    expect(adviceFor(s, 'frag').text).toBe('Frag Storm: Firewall 20 fails closed and denies Volumetric; Frag walks through');
    expect(adviceFor(s, 'portscan')).toEqual({ text: 'Port Scan: every gate’s rules are already showing', useful: false });
  });

  it('counts hidden gates for Port Scan', () => {
    expect(adviceFor(raid('fortress'), 'portscan').text).toBe('Port Scan: 4 gates’ rules are still hidden');
  });

  it('DNS Amp Burst needs a DNS Server up', () => {
    const s = raid('porch');
    expect(adviceFor(s, 'dnsamp')).toEqual({ text: 'DNS Amp Burst: DNS Server 60 is up: bounce off it', useful: true });
    s.nodes[at(s, 60)].alive = false;
    expect(adviceFor(s, 'dnsamp').useful).toBe(false);
  });

  it('LSA names the defense on the cheap route and a cable with a backup to push squads off', () => {
    expect(adviceFor(raid('star'), 'lsa').text).toBe('LSA Injection: the cheap route runs past IDS Sensor 30; cost 100 on the Firewall 20–NOC cable sends squads around it');
    expect(adviceFor(raid('porch'), 'lsa').text).toBe('LSA Injection: cost 1 on a cable draws your squads onto it, 100 pushes them off');
  });

  it('has one sentence for every kind on every Map network, without changing the raid', () => {
    for (const net of CAMPAIGN) {
      const s = raid(net.key);
      const before = JSON.stringify({ n: s.nodes.map((n) => [n.alive, n.hp, n.revealed]), l: s.links, t: s.tick });
      for (const k of ALL) {
        const a = adviceFor(s, k);
        expect(a.text.length).toBeGreaterThan(10);
        expect(a.text.length).toBeLessThan(140);
        expect(a.text).not.toMatch(/\.$/);
      }
      expect(JSON.stringify({ n: s.nodes.map((n) => [n.alive, n.hp, n.revealed]), l: s.links, t: s.tick })).toBe(before);
    }
  });
});
