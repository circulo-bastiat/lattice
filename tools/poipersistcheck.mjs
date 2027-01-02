#!/usr/bin/env node
// poipersistcheck.mjs — #14506: claimed POI tickets survive chunk unload/reload and save/load
// (vanilla persists `free_tickets`, .decomp/net/minecraft/world/poi/PointOfInterest.java).
//   node tools/poipersistcheck.mjs
import { loadEngine } from './loadsrc.mjs';

const P = loadEngine({ extra: ['02f_tags.js', '07_world.js', '07zu_poi.js'] });
const Poi = P.Poi, W = P.World, CH = P.CH, R = P.Reg;
W.init(1);
const bellState = R.realFirst[R.id.bell] + R.defaultState[R.id.bell];
const pos = { x: 3, y: 70, z: 5 };
const load = (bell) => {
  const c = W.makeChunk(0, 0); c.state = CH.GENERATED; W.chunks.set(W.key(0, 0), c);
  if (bell) W.setBlock(pos.x, pos.y, pos.z, bellState, true);
  return c;
};

// each scenario returns true when vanilla's behaviour holds
function claim() {
  Poi.clear(); W.chunks.clear(); Poi.init();
  const c = load(true);
  Poi.rescanNow();
  Poi.reserveTicket(pos); Poi.reserveTicket(pos);
  return c;
}
const evict = () => { W.chunks.delete(W.key(0, 0)); Poi.rescanNow(); };
const ticket = () => (Poi.get(pos) || {}).ticket;
const scenarios = {
  reload() { const c = claim(); evict(); const gone = !Poi.get(pos); W.chunks.set(W.key(0, 0), c); Poi.rescanNow(); return gone && Poi.isOccupied(pos) && ticket() === 2; },
  beforeRescan() { const c = claim(); evict(); W.chunks.set(W.key(0, 0), c); return ticket() === 2; },
  saveLoad() {
    const c = claim(); evict();
    const json = JSON.stringify(Poi.toJSON());
    Poi.clear(); Poi.fromJSON(JSON.parse(json)); W.chunks.set(W.key(0, 0), c); Poi.rescanNow();
    return ticket() === 2;
  },
  saveResident() { claim(); const j = Poi.toJSON(); Poi.fromJSON(j); Poi.rescanNow(); return Poi.fromSave && ticket() === 2; },
};
// the block vanished while unloaded: the ticket must not come back, even if a bell is placed again
function removed() {
  claim(); evict(); load(false); Poi.rescanNow();
  W.setBlock(pos.x, pos.y, pos.z, bellState, true); Poi.rescanNow();
  return ticket() === 0;
}

const fails = [];
for (const [name, fn] of Object.entries(scenarios)) if (!fn()) fails.push(name);
if (!removed()) fails.push('removed');

let breaks = 0;
Poi.restoring = false;
for (const name of ['reload', 'beforeRescan', 'saveLoad']) {
  if (!scenarios[name]()) breaks++; else fails.push('anti-vacuity: ' + name + ' passed with restore disabled');
}
Poi.restoring = true;

if (fails.length) { console.log('FAIL poipersistcheck: ' + fails.join('; ')); process.exit(1); }
console.log('PASS poipersistcheck — 5 scenarios, ' + breaks + ' breaks caught');
