import { useEffect, useMemo, useRef, type PointerEvent, type ReactNode } from 'react';
import { CAMPAIGN, PRESETS, SIM_VERSION, createRaid, m0Balance, previewPaths, runToEnd, type Layout } from '@peeringwar/sim';
import { game } from '../game';
import { drawLayout, pointAt, pulse, stopLayout, type ArtOpts } from '../nightArt';
import { CORES, starterHome } from '../progress';
import '../landing.css';

const SOURCE = 'https://github.com/windlej/peeringwar';
const byKey = (k: string) => CAMPAIGN.find((c) => c.key === k)!.layout;

/** The real route a Ping swarm takes from `border`, computed by the sim. */
function pingRoute(layout: Layout, border: number): number[] {
  const s = createRaid({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout, army: {}, seed: 1 }, m0Balance);
  const p = previewPaths(s, border).find((x) => x.profile === 'any');
  if (!p) return [];
  const path = [border];
  for (let i = 0; i < 20; i++) {
    const e = p.edges.find((x) => x.from === path[path.length - 1]);
    if (!e) break;
    path.push(e.to);
  }
  return path;
}

/** What actually goes dark when four Amplifiers come in from the east of Star (How to Play, lesson 3). */
function starBlackout(): Set<number> {
  const layout = PRESETS.find((p) => p.key === 'star')!.layout;
  const inputs = Array.from({ length: 4 }, () => ({ tick: 0, kind: 'deploy' as const, payload: 'amp' as const, border: 3 }));
  const { final } = runToEnd({ simVersion: SIM_VERSION, balanceVersion: m0Balance.version, layout, army: { amp: 4 }, seed: 1 }, inputs, m0Balance);
  return new Set(final.world.ids.filter((_, i) => !final.nodes[i].alive || final.nodes[i].breached));
}

function Art({ layout, opts, className, label }: { layout: Layout; opts?: ArtOpts; className?: string; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current!;
    const draw = () => drawLayout(c, layout, opts);
    document.fonts.ready.then(draw);
    const ro = new ResizeObserver(draw);
    ro.observe(c);
    return () => { ro.disconnect(); stopLayout(c); };
  }, [layout, opts]);
  return <canvas ref={ref} className={className} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true} />;
}

// ---------------------------------------------------------------- scroll fade: night shift to morning
const NIGHT = [8, 20, 38];
const MORNING = [239, 237, 239];
const lum = ([r, g, b]: number[]) => {
  const f = (c: number) => ((c /= 255) <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
};
const contrast = (a: number[], b: number[]) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
const mix = (a: number[], b: number[], t: number) => a.map((v, i) => Math.round(v + (b[i] - v) * t));
const css = (c: number[]) => `rgb(${c[0]},${c[1]},${c[2]})`;

/** Ground eases continuously; ink snaps to whichever ink reads better, and quieter inks back off only as far as contrast allows. */
function applyRegister(el: HTMLElement, t: number) {
  const ground = mix(NIGHT, MORNING, t);
  const light = [251, 249, 250];
  const dark = [4, 4, 4];
  const night = contrast(light, ground) >= contrast(dark, ground);
  const ink = night ? light : dark;
  const quiet = (target: number) => {
    for (let k = target; k > 0; k -= 0.02) {
      const c = mix(ink, ground, k);
      if (contrast(c, ground) >= 4.6) return c;
    }
    return ink;
  };
  const st = el.style;
  st.setProperty('--ground', css(ground));
  st.setProperty('--ink', css(ink));
  st.setProperty('--ink-2', css(quiet(0.12)));
  st.setProperty('--ink-3', css(quiet(0.2)));
  st.setProperty('--line', `rgba(${ink.join(',')},${night ? 0.14 : 0.16})`);
  st.setProperty('--surface', night ? `rgba(255,255,255,${0.035 + 0.03 * t})` : `rgba(4,4,4,${0.04})`);
  st.setProperty('--action', night ? '#fff4e2' : '#040404');
  st.setProperty('--action-ink', night ? '#040404' : '#fbf9fa');
  el.dataset.register = night ? 'night' : 'morning';
}

export function Landing() {
  const root = useRef<HTMLDivElement>(null);
  const fadeFrom = useRef<HTMLElement>(null);
  const fadeTo = useRef<HTMLElement>(null);

  useEffect(() => {
    const el = root.current!;
    let raf = 0;
    const update = () => {
      raf = 0;
      // Dawn breaks on the Field guide → Dev log boundary, over a short stretch of scroll, so every section
      // sits fully in night or morning instead of parking in mid-grey (D3). Smoothstep keeps the
      // in-between brief. `fadeFrom` stays the night side of the boundary.
      const edge = fadeTo.current!.offsetTop;
      const a = Math.max(fadeFrom.current!.offsetTop, edge - el.clientHeight * 0.65);
      const b = edge - el.clientHeight * 0.35;
      const x = Math.max(0, Math.min(1, (el.scrollTop - a) / Math.max(1, b - a)));
      applyRegister(el, x * x * (3 - 2 * x));
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    el.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { el.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); cancelAnimationFrame(raf); };
  }, []);

  const play = () => game.go('home');
  const jump = (id: string) => root.current?.querySelector(`#${id}`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });

  // The hero art answers a mouse: a lit building under the pointer lights its cables, and the Play button
  // sends a ring out of the NOC. Not on touch, and nightArt ignores both under reduced motion.
  const mouse = useMemo(() => matchMedia('(hover: hover) and (pointer: fine)'), []);
  const heroArt = () => root.current?.querySelector<HTMLCanvasElement>('.hero-art');
  const point = (e: PointerEvent, away = false) => {
    const c = heroArt();
    const over = !away && mouse.matches && e.pointerType !== 'touch' && !(e.target as Element).closest('a, button');
    if (c) pointAt(c, over ? e.clientX : null, e.clientY);
  };
  const beat = () => { const c = heroArt(); if (c) pulse(c); };

  // Computed once: the art options feed canvas effects, and two of them run the sim.
  const art = useMemo(() => {
    const maze = PRESETS.find((p) => p.key === 'maze')!.layout;
    const star = PRESETS.find((p) => p.key === 'star')!.layout;
    const starter = starterHome();
    return {
      // Hero: Backbone with its east side just gone dark, hostile traffic coming in through the fail-open gate
      // and on to the NOC. One path, so the moving traffic reads as a single stream.
      hero: { seed: 3, haze: 1.1, packet: 1.3, box: matchMedia('(max-width: 760px)').matches ? { x: 0.02, y: 0.06, w: 0.96, h: 0.36 } : innerWidth < 1100 ? { x: 0.5, y: 0.14, w: 0.52, h: 0.74 } : { x: 0.4, y: 0.08, w: 0.62, h: 0.9 }, dark: new Set([22, 13, 41, 50]), attacks: [{ path: [4, 22, 11, 1], units: 7 }],
        // The raid loops: the gate shuts, the firewall stutters back on and its neighbours follow, then the
        // traffic returns and overloads it, and the east side goes dark again. t = 0 is the still above.
        loop: { period: 16, calm: [4.5, 10.5], nodes: [{ id: 22, on: 7.4, off: 13.6, flicker: true }, { id: 13, on: 7.9, off: 14.3 }, { id: 41, on: 8.1, off: 14.7 }, { id: 50, on: 8.1, off: 14.7 }] },
        idle: true } as ArtOpts,
      maze,
      mazeOpts: { seed: 9, costs: true, packet: 1.35, attacks: [{ path: pingRoute(maze, 4), units: 5 }] } as ArtOpts,
      star,
      starOpts: { seed: 5, dark: starBlackout() } as ArtOpts,
      starter,
      starterOpts: { seed: 11, attacks: [{ path: pingRoute(starter, 3), units: 5 }] } as ArtOpts,
    };
  }, []);

  return (
    <div className="landing" ref={root}>
      <section className="hero" aria-labelledby="hero-h" onPointerMove={(e) => point(e)} onPointerLeave={(e) => point(e, true)}>
        <div className="wrap">
          <div className="brandrow">
            <span className="mark"><i />Peering War</span>
            <span className="note">A browser strategy game in early access.</span>
          </div>
          <nav aria-label="Main">
            <ul>
              <li><a href="#how" onClick={(e) => { e.preventDefault(); jump('how'); }}>How it plays</a></li>
              <li><a href="#cores" onClick={(e) => { e.preventDefault(); jump('cores'); }}>The five Cores</a></li>
              <li><a href="#log" onClick={(e) => { e.preventDefault(); jump('log'); }}>Dev log</a></li>
              <li><a href={SOURCE}>Source</a></li>
            </ul>
            {/* Quiet: the hero's button is the one filled Play action in this viewport (D3). */}
            <button className="btn secondary sm" onClick={play}>Play now</button>
          </nav>
        </div>
        <div className="wrap copy">
          <h1 id="hero-h">Keep the<br />lights on.</h1>
          <p className="lede">You run a network. Raid rival ISPs and put their lights out: their own routing steers your attack, so every network is a maze to read. Learn their tricks, defend your own, and climb the Cores.</p>
          <div className="actions">
            <button className="btn primary big" onClick={play} onPointerEnter={beat} onFocus={beat}>Play now</button>
            <a className="link more" href="#how" onClick={(e) => { e.preventDefault(); jump('how'); }}>How a raid works</a>
          </div>
          <p className="caption">Free. No account. Your network saves to this browser.</p>
          <div className="numbers">
            <dl>
              <div><dt>Cores to climb</dt><dd>5</dd></div>
              <div><dt>Networks to take down</dt><dd>{CAMPAIGN.length}</dd></div>
              <div><dt>Attack types</dt><dd>3</dd></div>
            </dl>
            <ul className="legend" aria-label="Map legend">
              <li><i className="lit" />Online</li>
              <li><i className="hostile" />Attack traffic</li>
              <li><i className="dark" />Gone dark</li>
            </ul>
          </div>
        </div>
        {/* Last, so a screen reader reaches the headline first; it still sits under the copy (.wrap has z-index 1). */}
        <Art layout={byKey('backbone')} opts={art.hero} className="hero-art" label="Backbone, the last network on the Map, under attack: cold traffic comes in through its east gate and heads for the NOC, and the buildings around that gate have gone dark." />
      </section>

      <section className="band" id="how" aria-labelledby="how-h">
        <div className="wrap">
          <p className="eyebrow">How it plays</p>
          <h2 id="how-h">Raid. Learn.<br />Build. Climb.</h2>
          <p className="note-line">You start by raiding networks on the Map. Every raid teaches you something your own network will need: each defense you build is a route someone else will walk.</p>
          <ol className="steps">
            <li className="step">
              <Art layout={art.star} className="feat-art" opts={art.starOpts} label="The Star network after four Amplifiers cut its weak cables: the cut-off side has gone dark." />
              <span className="feat-n" aria-hidden="true">01</span>
              <h3>Raid first.</h3>
              <p>Pick a rival on the Map and send attack traffic in through a Border Router. Cut a building off for ten seconds and it goes dark, neighbourhood and all. Four Amplifiers did this to Star.</p>
            </li>
            <li className="step">
              <Art layout={art.maze} className="feat-art" opts={art.mazeOpts} label="The Maze network, with the real route a Ping swarm takes from the north border." />
              <span className="feat-n" aria-hidden="true">02</span>
              <h3>Routing is the maze.</h3>
              <p>Attack traffic takes the cheapest path through the defender’s own cables. Read their routing and you know where your swarm will go. The route in this picture is the one the game computes.</p>
            </li>
            <li className="step">
              <Art layout={art.starter} className="feat-art" opts={art.starterOpts} label="The Home Lab network every player starts with, and the route a Ping swarm takes in from its east border." />
              <span className="feat-n" aria-hidden="true">03</span>
              <h3>Keep your own lights on.</h3>
              <p>Lay cables, add backups, set costs and write firewall rules. Overnight, ghost attackers raid what you built while you’re away.</p>
            </li>
            <li className="step" id="cores">
              <CoreLadder />
              <span className="feat-n" aria-hidden="true">04</span>
              <h3>Climb five Cores.</h3>
              <p>Start at Core 1 with one attack and a home lab. Each Core adds an idea or two, and the Map teaches each one with a network built around it.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="band" id="play" aria-labelledby="play-h">
        <div className="wrap">
          <div className="closing">
            <p className="eyebrow">Play</p>
            <h2 id="play-h">Someone else’s lights are still on.</h2>
            <p>Your first target is one Border Router and a porch light. Turn it off. Then keep your own lights on through the night.</p>
            <button className="btn primary big" onClick={play}>Play now</button>
            <p className="teaser">
              <span className="climb" aria-hidden="true">
                {CORES.map((c) => (
                  <span key={c.level}>
                    {CAMPAIGN.filter((n) => n.core === c.level).map((n) => <i key={n.key} style={{ transitionDelay: `${CAMPAIGN.indexOf(n) * 40}ms` }} />)}
                  </span>
                ))}
              </span>
              {CAMPAIGN.length} networks. {CORES.length} Cores. How far can you climb?
            </p>
            <p className="caption">Free. No account. No download. Your network saves to this browser.</p>
            <p className="caption">Plays best in Chrome, Firefox or Safari on a desktop, at 1280 × 720 or larger, with a mouse and keyboard.</p>
          </div>
        </div>
      </section>

      <section className="band" id="guide" ref={fadeFrom} aria-labelledby="guide-h">
        <div className="wrap">
          <p className="eyebrow">Field guide</p>
          <h2 id="guide-h">Know your tools.</h2>
          <div className="compare">
            <List title="Attacking" items={[
              ['Pick a door', 'Every Border Router leads somewhere different.'],
              ['Ping Flood', 'Heads for the nearest service and jams thin cables on the way.'],
              ['SYN Flood', 'Breaks a firewall five times faster.'],
              ['Amplifier', 'Floods the one cable that has no backup.'],
              ['Traceroute', 'Reveals the hidden rules on one path.'],
              ['Stars', '50% outage, NOC dark, all dark.'],
            ]} />
            <List title="Your own network, alongside" items={[
              ['Edit network', 'Opens from Home whenever you want it. Not needed for your first raid.'],
              ['Lay cables', 'Copper first. Fiber reaches further at Core 3.'],
              ['Set costs', 'Drag attackers past your sensors.'],
              ['Add backups', 'A cut cable should reroute, not black out.'],
              ['Write rules', 'Choose what each firewall blocks.'],
              ['Fail open or closed', 'Decide what a swamped gate does.'],
              ['Overnight', 'Ghost attackers test what you built while you’re away.'],
            ]} />
          </div>
          <h3 id="cast-h" className="sr-only">The buildings</h3>
          <ul className="cast" aria-labelledby="cast-h">
            {CAST.map(([name, role, glyph]) => (
              <li key={name}>{glyph}<b>{name}</b><span>{role}</span></li>
            ))}
          </ul>
          <p className="caption">Every building is a light. Cut it off for ten seconds and the light goes out.</p>
        </div>
      </section>

      <section className="band" id="log" ref={fadeTo} aria-labelledby="log-h">
        <div className="wrap notes">
          <div>
            <p className="eyebrow">Dev log</p>
            <h2 id="log-h">Notes from the build</h2>
          </div>
          <article className="post">
            <time dateTime="2026-12-03">3 December 2026</time>
            <h3>Lights on: a new look, and a climb</h3>
            <p>The sandbox is gone from the front door. You now start at Core 1 with a two-border network and one attack type, and every Core adds an idea. The look changed to match: your network is light, attackers are cold light, and anything offline goes dark.</p>
          </article>
        </div>
      </section>

      <footer className="foot" aria-labelledby="foot-h">
        <h2 id="foot-h" className="sr-only">Site links</h2>
        <div className="wrap foot-grid">
          <div className="foot-brand">
            <span className="mark"><i />Peering War</span>
            <p>A hobby project. Free, no ads, no accounts.</p>
            <p>Want to run it yourself? It’s <a href={SOURCE}>on GitHub</a>.</p>
          </div>
          <FootCol title="Play" links={[['Your network', play], ['The Map', () => game.go('map')], ['Sandbox', () => { location.href = '?sandbox'; }]]} />
          <FootCol title="Learn" links={[['How it plays', () => jump('how')], ['The five Cores', () => jump('cores')], ['Field guide', () => jump('guide')]]} />
          <FootCol title="Project" links={[['Dev log', () => jump('log')], ['Source', SOURCE], ['Design document', `${SOURCE}/blob/main/docs/design/GDD.md`], ['Progression plan', `${SOURCE}/blob/main/docs/design/PROGRESSION.md`]]} />
        </div>
        <div className="wrap foot-base">
          <span>© 2026 Peering War</span>
          <span>Private ASNs and abstract mechanics only. No real vendors, malware or companies.</span>
        </div>
      </footer>
    </div>
  );
}

function List({ title, items }: { title: string; items: [string, string][] }) {
  return (
    <div className="list">
      <h3>{title}</h3>
      <ul>{items.map(([a, b]) => <li key={a}><b>{a}</b><span>{b}</span></li>)}</ul>
    </div>
  );
}

/** The climb as type: each Core, the three networks on the Map that teach it, and how much of the five is lit. */
function CoreLadder() {
  return (
    <ol className="core-ladder" aria-label="The five Cores">
      {CORES.map((c) => (
        <li key={c.level}>
          <span className="core-lights" aria-hidden="true">
            {CORES.map((q) => <i key={q.level} className={q.level <= c.level ? 'lit' : 'dark'} />)}
          </span>
          <b>Core {c.level} · {c.title}</b>
          <span className="core-nets">{CAMPAIGN.filter((n) => n.core === c.level).map((n) => n.name).join(' · ')}</span>
        </li>
      ))}
    </ol>
  );
}

function FootCol({ title, links }: { title: string; links: [string, string | (() => void)][] }) {
  return (
    <div className="foot-col">
      <h3>{title}</h3>
      <ul>
        {links.map(([label, to]) => (
          <li key={label}>{typeof to === 'string' ? <a href={to}>{label}</a> : <button className="link" onClick={to}>{label}</button>}</li>
        ))}
      </ul>
    </div>
  );
}

const g = (children: ReactNode) => <svg viewBox="0 0 40 40" className="cast-glyph" aria-hidden="true">{children}</svg>;
const CAST: [string, string, ReactNode][] = [
  ['NOC', 'The heart. Take it dark for a star of its own.', g(<rect x="11" y="11" width="18" height="18" rx="4" className="fill" />)],
  ['Border Router', 'Where all traffic gets in.', g(<><rect x="11" y="11" width="18" height="18" rx="4" className="line" /><circle cx="20" cy="20" r="3" className="fill" /></>)],
  ['Router', 'Forwards along the cheapest path.', g(<circle cx="20" cy="20" r="6" className="fill" />)],
  ['Firewall', 'A gate with rules.', g(<rect x="17" y="8" width="6" height="24" rx="3" className="fill" />)],
  ['IDS Sensor', 'Shoots what passes nearby.', g(<path d="M20 9 31 20 20 31 9 20Z" className="line" />)],
  ['Customer Hub', 'Homes that pay for the lights.', g(<><circle cx="20" cy="20" r="3.5" className="fill" />{[[9, 14], [30, 13], [12, 28], [28, 29], [20, 9], [7, 22], [33, 24], [21, 32], [14, 19], [26, 21]].map(([x, y], i) => <rect key={i} x={x} y={y} width="1.6" height="1.6" className="fill dim" />)}</>)],
];
