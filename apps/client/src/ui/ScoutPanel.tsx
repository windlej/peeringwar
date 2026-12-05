import { useEffect } from 'react';
import { game } from '../game';
import { borderIds, doorRoute, ecmpSplit, finalText, hasDefenses, listNames, lossesText, outcomeText, predictFlood, scoutSentence, splitText, type DoorRoute, type FloodPrediction } from '../predict';
import { nodeName } from '../raidToasts';
import { setScoutOverlay } from '../scoutOverlay';
import './scout.css';

const starCount = (p: FloodPrediction) => (p.stars.half ? 1 : 0) + (p.stars.noc ? 1 : 0) + (p.stars.all ? 1 : 0);

/**
 * Scout report (scouting phase): for the selected Border Router (the one last previewed, else the
 * first), what the selected payload will really do, from predict.ts (the real sim): its route chain
 * (first target → what it hits next → final destination), which cable it jams, which buildings that cuts off, and how dark your whole army gets sending
 * every squad here one a second. On a network with several doors, every door is compared in a
 * stacked list; picking a row previews that door.
 */
export function ScoutPanel() {
  const r = game.raid!;
  const layout = r.setup.layout;
  const borders = borderIds(layout);
  const sel = r.preview && borders.includes(r.preview.border) ? r.preview.border : borders[0];
  const payload = r.payload;
  const army = Math.max(1, r.setup.army[payload] ?? 1);
  const one = sel !== undefined ? predictFlood(layout, sel, { payload, squads: 1 }) : null;
  const plan = sel !== undefined ? predictFlood(layout, sel, { payload, squads: army, gap: 10 }) : null;
  const rush = sel !== undefined && army > 1 ? predictFlood(layout, sel, { payload, squads: army, gap: 0 }) : null;
  const route = sel !== undefined ? doorRoute(layout, sel, payload) : null;
  const shownRoute = route ? routeIds(route) : [];
  const split = sel !== undefined ? ecmpSplit(layout, sel, payload) : null;
  const defended = hasDefenses(layout);

  useEffect(() => {
    setScoutOverlay(one && sel !== undefined ? { border: sel, jamLinks: one.jamLinks, cutNodes: one.cutNodes, route: shownRoute } : null);
  }, [layout, sel, payload, one]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => setScoutOverlay(null), []);

  if (!one || !plan || !route || sel === undefined) return null;
  const name = payload === 'ping' ? 'Ping Flood' : payload === 'syn' ? 'SYN Flood' : 'Amplifier';
  const unit = payload === 'ping' ? 'squads' : `${name}s`;
  const planWho = army === 1 ? `Your one ${payload === 'ping' ? 'squad' : name}` : `Your ${army} ${unit} here, one a second`;
  return (
    <section className="scout-panel" aria-label="Scout report">
      <h2 className="sp-title">Scout report</h2>
      <p className="sp-head">
        From <b>{nodeName(layout, sel)}</b>, {name}:
      </p>
      {route.chain.length > 0 ? (
        <RouteChain layout={layout} route={route} />
      ) : (
        <p className="sp-route-one"><span className="sp-k">First target</span> <b>{one.target}</b></p>
      )}
      {split && <p className="sp-split">{splitText(layout, split)}</p>}
      <p className="sp-jam">{scoutSentence(layout, one)}</p>
      <p className="sp-out">
        {planWho}: <b>{outcomeText(plan)}</b>
      </p>
      {defended && <p className={`sp-loss ${plan.defenseKills.length ? '' : 'sp-loss-none'}`}>{lossesText(layout, plan)}</p>}
      {plan.darkNames.length > 0 && (
        <p className="sp-dark">
          By the end, dark: {listNames(plan.darkNames, 3)}. Order and timing shift with your spacing.
        </p>
      )}
      {rush && starCount(rush) !== starCount(plan) && (
        <p className="sp-alt">All {army} at once instead: ≈{rush.pctDark}% outage, {starCount(rush)}★.</p>
      )}
      {!defended && <p className="sp-nodef">This network has no defenses.</p>}
      {borders.length > 1 && (
        <div className="sp-doors" role="group" aria-label={`Compare doors: your ${army} ${unit}, one a second`}>
          <h3 className="sp-sub">Compare doors <span>({army === 1 ? 'one' : army} {army === 1 ? unit.replace(/s$/, '') : unit}, one a second)</span></h3>
          {borders.map((b) => {
            const d1 = predictFlood(layout, b, { payload, squads: 1 });
            const d = predictFlood(layout, b, { payload, squads: army, gap: 10 });
            const rt = doorRoute(layout, b, payload);
            const n = starCount(d);
            return (
              <button key={b} type="button" className={`sp-door ${b === sel ? 'on' : ''}`} aria-pressed={b === sel} onClick={() => game.raidPreview(b)}>
                <span className="sp-door-top">
                  <b>{nodeName(layout, b)}</b>
                  <span className="sp-door-score" aria-label={`about ${d.pctDark}% outage, ${n} of 3 stars`}>≈{d.pctDark}% · {n}★</span>
                </span>
                <span className="sp-door-line">First target: {rt.first !== null ? nodeName(layout, rt.first) : d1.target}</span>
                {rt.chain.length > 0 && <span className={`sp-door-line ${rt.reachesNoc ? 'sp-noc' : ''}`}>{finalText(layout, rt)}</span>}
                <span className="sp-door-line">{d1.noJam ? 'Jams no cable' : <>Jams {d1.jamCables[0]}{d1.cutNames.length ? <>, cuts off {listNames(d1.cutNames, 3)}</> : ''}</>}</span>
                {d.defenseKills.length > 0 && <span className="sp-door-line sp-door-loss">Most losses: {nodeName(layout, d.defenseKills[0].node)}</span>}
              </button>
            );
          })}
        </div>
      )}
      <ScoutLegend />
    </section>
  );
}

/** The services shown in the chain, first target through final destination (what the board numbers). */
function routeIds(r: DoorRoute): number[] {
  if (!r.chain.length) return [];
  const end = r.final !== null ? r.chain.indexOf(r.final) : r.chain.length - 1;
  return r.chain.slice(0, end + 1);
}

/**
 * First target → then … → final destination, as an ordered list. Middle steps are capped at two
 * ("+3 more"); the final destination is always shown, and says so when the door never reaches the NOC.
 */
function RouteChain({ layout, route }: { layout: Parameters<typeof nodeName>[0]; route: DoorRoute }) {
  const ids = routeIds(route);
  const first = ids[0];
  const last = ids.length > 1 ? ids[ids.length - 1] : null;
  const middle = ids.slice(1, -1);
  const shownMid = middle.slice(0, 2);
  const firstIsFinal = last === null;
  return (
    <>
      <ol className="sp-route" aria-label="Route if each target falls">
        <li>
          <span className="sp-k">1 · First target</span> <b>{nodeName(layout, first)}</b>
          {firstIsFinal && route.reachesNoc && <span className="sp-k"> · also the final destination</span>}
        </li>
        {shownMid.map((id, i) => (
          <li key={id}><span className="sp-k">{i + 2} · Then</span> {nodeName(layout, id)}</li>
        ))}
        {middle.length > shownMid.length && <li className="sp-more">+{middle.length - shownMid.length} more on the way</li>}
        {last !== null && (
          <li className={`sp-final ${route.reachesNoc ? 'sp-noc' : ''}`}>
            <span className="sp-k">end · Final destination</span> <b>{nodeName(layout, last)}</b>
          </li>
        )}
      </ol>
      {route.hasNoc && !route.reachesNoc && <p className="sp-final-note">{finalText(layout, route)}. No cable from this door leads to it.</p>}
      {route.firewalls.length > 0 && (
        <p className="sp-fw">Passes {listNames(route.firewalls.map((id) => firewallText(layout, id)), 3)} on the way; {route.firewalls.length === 1 ? 'its rules stay' : 'their rules stay'} hidden, so squads may be stopped there.</p>
      )}
      <p className="sp-assume">Assumes each target falls; defenses can stop squads sooner.</p>
    </>
  );
}

/** "Firewall 21 (fails open when swamped)": the fail mode is printed on the board too, so it is no secret. */
function firewallText(layout: Parameters<typeof nodeName>[0], id: number): string {
  const mode = layout.nodes.find((n) => n.id === id)?.firewall?.failMode;
  return mode ? `${nodeName(layout, id)} (fails ${mode} when swamped)` : nodeName(layout, id);
}

/** Always visible while scouting: what "first target" and "final destination" mean, and the board badges. */
function ScoutLegend() {
  return (
    <dl className="sp-legend" aria-label="Scout terms">
      <div><dt>First target</dt><dd>the nearest building squads from this door hit first; the dotted line on the map ends there.</dd></div>
      <div><dt>Final destination</dt><dd>where this door leads once earlier targets fall: the NOC if any path reaches it.</dd></div>
      <div><dt>1 · 2 · end</dt><dd>badges on the map mark that order.</dd></div>
    </dl>
  );
}
