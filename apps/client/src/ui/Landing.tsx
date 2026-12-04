import { useEffect, useMemo, useRef, type ReactNode } from 'react';
import { CAMPAIGN, PRESETS, SIM_VERSION, createRaid, m0Balance, previewPaths, runToEnd, type Layout } from '@peeringwar/sim';
import { game } from '../game';
import { drawLayout, type ArtOpts } from '../nightArt';
import { CORES } from '../progress';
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
    return () => ro.disconnect();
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
      // Dawn breaks on the Play → Dev log boundary, over a short stretch of scroll, so every section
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

  // Computed once: the art options feed canvas effects, and two of them run the sim.
  const art = useMemo(() => {
    const maze = PRESETS.find((p) => p.key === 'maze')!.layout;
    const star = PRESETS.find((p) => p.key === 'star')!.layout;
    return {
      // Hero: Backbone with its east side just gone dark, hostile traffic coming in through the fail-open gate.
      hero: { seed: 3, haze: 1.1, box: innerWidth < 760 ? { x: 0.02, y: 0.06, w: 0.96, h: 0.36 } : { x: 0.4, y: 0.08, w: 0.62, h: 0.9 }, dark: new Set([22, 13, 41, 50]), attacks: [{ path: [4, 22, 13], units: 6 }, { path: [4, 22, 11, 1], units: 8 }] } as ArtOpts,
      maze,
      mazeOpts: { seed: 9, costs: true, attacks: [{ path: pingRoute(maze, 4), units: 7 }] } as ArtOpts,
      star,
      starOpts: { seed: 5, dark: starBlackout() } as ArtOpts,
      fronts: { seed: 21, haze: 1.2 } as ArtOpts,
      knock: { seed: 4 } as ArtOpts,
      watch: { seed: 8 } as ArtOpts,
    };
  }, []);

  return (
    <div className="landing" ref={root}>
      <section className="hero" aria-labelledby="hero-h">
        <Art layout={byKey('backbone')} opts={art.hero} className="hero-art" />
        <div className="wrap">
          <div className="brandrow">
            <span className="mark"><i />Peering War</span>
            <span className="note">Browser strategy · early prototype</span>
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
          <p className="lede">Build an ISP from a home lab to a backbone. Attack traffic follows your own routing table, so every cable you lay is part of the maze.</p>
          <div className="actions">
            <button className="btn primary" onClick={play}>Play now</button>
            <button className="btn secondary" onClick={() => jump('how')}>How routing works</button>
          </div>
          <p className="caption">Free. No account. Your network saves to this browser.</p>
          <div className="numbers">
            <dl>
              <div><dt>Cores to climb</dt><dd>5</dd></div>
              <div><dt>Networks to take down</dt><dd>{CAMPAIGN.length}</dd></div>
              <div><dt>Attack types</dt><dd>3</dd></div>
            </dl>
            <ul className="legend" aria-label="Map legend">
              <li><i className="lit" />Your light</li>
              <li><i className="hostile" />Hostile traffic</li>
              <li><i className="dark" />Gone dark</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="band" id="how" aria-labelledby="how-h">
        <div className="wrap">
          <p className="eyebrow">How it plays</p>
          <h2 id="how-h">Two sides, one routing table.</h2>
          <div className="compare">
            <List title="Attacking" items={[
              ['Pick a door', 'Every Border Router leads somewhere different.'],
              ['Ping Flood', 'Swarms the nearest service it can reach.'],
              ['SYN Flood', 'Breaks a firewall five times faster.'],
              ['Amplifier', 'Floods the one cable that has no backup.'],
              ['Traceroute', 'Reveals the hidden rules on one path.'],
              ['Stars', 'Half dark, NOC dark, all dark.'],
            ]} />
            <List title="Defending" items={[
              ['Lay cables', 'Copper first. Fiber reaches further at Core 3.'],
              ['Set costs', 'Drag attackers past your sensors.'],
              ['Add backups', 'A cut cable should reroute, not black out.'],
              ['Write rules', 'Choose what each firewall blocks.'],
              ['Fail open or closed', 'Decide what a swamped gate does.'],
              ['Overnight', 'Ghost attackers test what you built while you’re away.'],
            ]} />
          </div>
          <p className="note-line">Both lists read the same table. Every defense you build is a route someone else will walk.</p>
        </div>
      </section>

      <section className="band tight" aria-labelledby="cast-h">
        <div className="wrap">
          <h2 id="cast-h" className="sr-only">The buildings</h2>
          <ul className="cast">
            {CAST.map(([name, role, glyph]) => (
              <li key={name}>{glyph}<b>{name}</b><span>{role}</span></li>
            ))}
          </ul>
          <p className="caption">Every building is a light. Cut it off for ten seconds and the light goes out.</p>
        </div>
      </section>

      <section className="band" aria-labelledby="feat-h">
        <div className="wrap">
          <h2 id="feat-h" className="sr-only">What makes it different</h2>
          <Feature n="01" title="Routing is the maze" art={<Art layout={art.maze} className="feat-art" opts={art.mazeOpts} label="The Maze network, with the real route a Ping swarm takes from the north border" />}>
            Attack traffic takes the cheapest path through <em>your</em> cables. Raise a cable’s cost and the swarm walks the long way, past your sensors. The route in this picture is the one the game actually computes.
          </Feature>
          <Feature n="02" flip title="Offline means dark" art={<Art layout={art.star} className="feat-art" opts={art.starOpts} label="The Star network after four Amplifiers cut its weak cables: the cut-off side has gone dark" />}>
            You don’t have to destroy a building to win. Cut it off from every border for ten seconds and it goes dark, with its whole neighbourhood. Four Amplifiers did this to the Star network without touching a single building.
          </Feature>
          <Feature n="03" id="cores" title="Climb five Cores" art={<CoreStrip />}>
            You start with a home lab: two borders, one kind of attack, copper cables. Each Core adds one or two ideas, and the Map teaches each idea with a network built around it. Fifteen networks, three per Core.
          </Feature>
        </div>
      </section>

      <section className="band" ref={fadeFrom} aria-labelledby="play-h">
        <div className="wrap play">
          <div className="play-main">
            <p className="eyebrow">Play</p>
            <h2 id="play-h">It runs in your browser.</h2>
            <button className="btn secondary big" onClick={play}>Play now</button>
            <p className="caption">Or run it yourself:</p>
            <pre className="cmd" aria-label="Command to run locally"><code>npm install && npm run dev</code></pre>
          </div>
          <ul className="ways">
            <li><b>Desktop browser</b><span>Chrome, Firefox or Safari, at 1280 × 720 or larger. Mouse and keyboard.</span></li>
            <li><b>Run locally</b><span>Clone the <a href={SOURCE}>source</a>, then the command above. Opens on port 5173.</span></li>
            <li><b>Self-host</b><span><code>npm run build</code> makes plain static files. Any static host works.</span></li>
          </ul>
        </div>
      </section>

      <section className="band" id="log" ref={fadeTo} aria-labelledby="log-h">
        <div className="wrap">
          <p className="eyebrow">Dev log</p>
          <h2 id="log-h">Notes from the build</h2>
          <article className="post featured">
            <Art layout={byKey('fronts')} className="post-art" opts={art.fronts} label="The Two Fronts network at night" />
            <div className="post-body">
              <time dateTime="2026-12-03">3 December 2026</time>
              <h3>Lights on: a new look, and a climb</h3>
              <p>The sandbox is gone from the front door. You now start at Core 1 with a two-border network and one attack type, and every Core adds an idea. The look changed to match: your network is light, attackers are cold light, and anything offline goes dark.</p>
            </div>
          </article>
          <div className="posts">
            <article className="post">
              <Art layout={byKey('knock')} className="post-art small" opts={art.knock} label="The Knock First network" />
              <time dateTime="2026-12-03">3 December 2026</time>
              <h3>Fifteen networks, one idea each</h3>
              <p>We simulated about 80,000 raids to find the best plan for every network on the Map, then set each chapter’s star requirement from what’s actually reachable.</p>
            </article>
            <article className="post">
              <Art layout={byKey('watch')} className="post-art small" opts={art.watch} label="The Night Watch network" />
              <time dateTime="2026-12-03">3 December 2026</time>
              <h3>M0: is routing a maze?</h3>
              <p>The first prototype: a deterministic, integer-only sim where attackers follow the defender’s routing. Every raid is a replay you can scrub.</p>
            </article>
          </div>
        </div>
      </section>

      <section className="band" aria-labelledby="close-h">
        <div className="wrap">
          <div className="closing">
            <h2 id="close-h">Your first network is two borders and a porch light.</h2>
            <p>Keep it on through the night. Then go turn off someone else’s.</p>
            <div className="actions">
              <button className="btn primary" onClick={play}>Play now</button>
              <button className="btn secondary" onClick={() => jump('how')}>How it plays</button>
            </div>
          </div>
        </div>
      </section>

      <footer className="foot">
        <div className="wrap foot-grid">
          <div className="foot-brand">
            <span className="mark"><i />Peering War</span>
            <p>A hobby project. Free, no ads, no accounts.</p>
          </div>
          <FootCol title="Play" links={[['Your network', play], ['The Map', () => game.go('map')], ['Sandbox', () => { location.href = '?sandbox'; }]]} />
          <FootCol title="Learn" links={[['How it plays', () => jump('how')], ['The five Cores', () => jump('cores')], ['Dev log', () => jump('log')]]} />
          <FootCol title="Project" links={[['Source', SOURCE], ['Design document', `${SOURCE}/blob/main/docs/design/GDD.md`], ['Progression plan', `${SOURCE}/blob/main/docs/design/PROGRESSION.md`]]} />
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

function Feature({ n, title, art, flip, id, children }: { n: string; title: string; art: ReactNode; flip?: boolean; id?: string; children: ReactNode }) {
  return (
    <div className={`feature ${flip ? 'flip' : ''}`} id={id}>
      <div className="feat-media">{art}</div>
      <div className="feat-text">
        <span className="feat-n">{n}</span>
        <h3>{title}</h3>
        <p>{children}</p>
      </div>
    </div>
  );
}

const STRIP = ['porch', 'closed', 'star', 'bump', 'backbone'];
const STRIP_OPTS: ArtOpts[] = STRIP.map((_, i) => ({ seed: i + 2, homes: 30 }));
function CoreStrip() {
  return (
    <ol className="core-strip" aria-label="The five Cores">
      {CORES.map((c, i) => (
        <li key={c.level}>
          <Art layout={byKey(STRIP[i])} className="strip-art" opts={STRIP_OPTS[i]} />
          <b>Core {c.level}</b>
          <span>{c.title}</span>
        </li>
      ))}
    </ol>
  );
}

function FootCol({ title, links }: { title: string; links: [string, string | (() => void)][] }) {
  return (
    <div className="foot-col">
      <h4>{title}</h4>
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
  ['NOC', 'The heart. Lose it, lose two stars.', g(<rect x="11" y="11" width="18" height="18" rx="4" className="fill" />)],
  ['Border Router', 'Where all traffic gets in.', g(<><rect x="11" y="11" width="18" height="18" rx="4" className="line" /><circle cx="20" cy="20" r="3" className="fill" /></>)],
  ['Router', 'Forwards along the cheapest path.', g(<circle cx="20" cy="20" r="6" className="fill" />)],
  ['Firewall', 'A gate with rules.', g(<rect x="17" y="8" width="6" height="24" rx="3" className="fill" />)],
  ['IDS Sensor', 'Shoots what passes nearby.', g(<path d="M20 9 31 20 20 31 9 20Z" className="line" />)],
  ['Customer Hub', 'Homes that pay for the lights.', g(<><circle cx="20" cy="20" r="3.5" className="fill" />{[[9, 14], [30, 13], [12, 28], [28, 29], [20, 9], [7, 22], [33, 24], [21, 32], [14, 19], [26, 21]].map(([x, y], i) => <rect key={i} x={x} y={y} width="1.6" height="1.6" className="fill dim" />)}</>)],
];
