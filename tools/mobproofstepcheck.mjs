// #13390: breaks the mobproof step producer's own data and requires each break to be caught.
import { prove, stepFacts, fallRows } from './mobproofstep.mjs';
const falls = fallRows('zombie\tZombieEntity\tliving\tLivingEntity\tliving\tLivingEntity\nchicken\tChickenEntity\tfalse\tChickenEntity\tliving\tLivingEntity\nfox\tFoxEntity\tliving\tLivingEntity\toverride\tFoxEntity\nboat\tBoatEntity\tentity\tEntity\tnone\t\ngoat\tGoatEntity\tliving\tLivingEntity\toverride\tGoatEntity\nhorse\tHorseEntity\tcustom\tHorseBaseEntity\toverride\tHorseBaseEntity\n');
const src = { LivingEntity: 'class LivingEntity extends Entity { this.stepHeight = 0.6F;', Entity: 'class Entity {', ZombieEntity: 'class ZombieEntity extends LivingEntity {', ChickenEntity: 'class ChickenEntity extends LivingEntity {', FoxEntity: 'class FoxEntity extends LivingEntity {', BoatEntity: 'class BoatEntity extends Entity {', Big: 'class Big extends LivingEntity { this.stepHeight = 1.0F;', Goat: 'class Goat extends LivingEntity {', GoatEntity: 'class GoatEntity extends LivingEntity {', HorseEntity: 'class HorseEntity extends LivingEntity {', Pg: 'class Pg extends LivingEntity implements ItemSteerable {' };
const sf = (c) => stepFacts(c, (x) => src[x] ?? null);
const facts = { zombie: sf('ZombieEntity'), chicken: sf('ChickenEntity'), fox: sf('FoxEntity'), boat: sf('BoatEntity'), goat: sf('GoatEntity'), horse: sf('HorseEntity') };
const good = { step: (t) => (t === 'boat' ? 0 : 0.6), climbs: (t, r) => r <= (t === 'boat' ? 0 : 0.6), fall: (t, d) => (t === 'chicken' ? 0 : t === 'goat' ? Math.max(0, Math.ceil(d - 3) - 10) : t === 'horse' ? Math.max(0, Math.ceil(Math.fround(Math.fround(d * 0.5) - 3))) : t === 'fox' ? Math.max(0, Math.ceil(d - 5)) : Math.max(0, Math.ceil(d - 3))), jump: () => 0.42 };
let bad = 0, caught = 0;
const R = ['zombie', 'chicken', 'fox', 'boat', 'goat', 'horse'];
const base = prove(R, facts, falls, good); if (R.some((m) => base[m].failed.length)) { bad++; console.log('baseline wrong ' + JSON.stringify(base)); }
if (sf('Big').free !== 1 || sf('Pg').free !== 0.5 || sf('BoatEntity').free !== 0) { bad++; console.log('stepFacts wrong'); }
const brk = (n, patch, m = 'zombie') => { const r = prove(R, facts, falls, { ...good, ...patch })[m]; if (r.failed.length) caught++; else { bad++; console.log('NOT CAUGHT ' + n); } };
brk('step 1.0', { step: () => 1.0 }); brk('step 0', { step: () => 0 }); brk('climbs full block', { climbs: () => true }); brk('never climbs', { climbs: () => false });
brk('fall off by one', { fall: (t, d) => Math.max(0, Math.ceil(d - 2)) }); brk('chicken takes damage', { fall: (t, d) => Math.ceil(d - 3) }, 'chicken');
brk('fox uses 3 free', { fall: (t, d) => Math.max(0, Math.ceil(d - 3)) }, 'fox'); brk('jump 0.5', { jump: () => 0.5 }); brk('no jump', { jump: () => null });
brk('goat without -10', { fall: (t, d) => Math.max(0, Math.ceil(d - 3)) }, 'goat'); brk('horse uses living formula', { fall: (t, d) => Math.max(0, Math.ceil(d - 3)) }, 'horse');
brk('boat steps', { step: () => 0.6 }, 'boat');
if (prove(['nobody'], facts, falls, good).nobody.failed.length) caught++; else { bad++; console.log('NOT CAUGHT missing facts'); }
console.log(bad ? 'FAIL' : `mobproofstepcheck ok: ${caught} breaks caught`);
process.exit(bad ? 1 : 0);
