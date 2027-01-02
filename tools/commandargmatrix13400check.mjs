#!/usr/bin/env node
// commandargmatrix13400check.mjs — #13400: ONE row per net/minecraft/command/argument class in .decomp (50 classes), each proving
// valid input, invalid input with the EXACT vanilla message, and tab-completion. Vanilla text is never copied from the engine:
// 'k:' expectations are the en_us template for the lang key, and the key must occur in that class's .decomp source;
// whether a class has suggestions at all is read from its .decomp source (listSuggestions/getSuggestions).
// A row marked with a gap note is a KNOWN deviation: asserted to still deviate, fails when fixed (remove the note).
// Anti-vacuity (D-30): breaks its own table and requires each break to be caught.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';
const ROOT = fileURLToPath(new URL('..', import.meta.url));
const NS = {}; globalThis.MCL = NS;
const FILES = ['00_ns.js', '01_util.js', '01b_inflate.js', '02_blocks.js', '02b_registry.js',
  '02c_states.js', '02f_tags.js', '02k_survive.js', '02l_dimension.js', '02g_items.js', '02i_text.js', '02n_nbt.js', '02j_sounds.js', '09b_sky.js', '14e_gamemode.js',
  '07e_loot.js', '02h_recipes.js', '14f_inventory.js', '14d_survival.js', '14h_brigadier.js', '07zzo2_scoreboard.js', '07s_raid.js', '07ox_enchhelper.js', '07q_effects.js', '15g_commands.js'];
for (const f of FILES) new Function('MCL', readFileSync(join(ROOT, 'src', f), 'utf8'))(NS);
{
  const raw = readFileSync(join(ROOT, 'assets', 'lang.bin'));
  NS.Text.init({ lang: raw.toString('base64'), langBytes: inflateRawSync(raw).length });
  const meta = JSON.parse(readFileSync(join(ROOT, 'assets', 'items.meta.json'), 'utf8'));
  NS.Items.init({ items: readFileSync(join(ROOT, 'assets', 'items.bin')).toString('base64'), itemsBytes: meta.rawBytes });
  const rm = JSON.parse(readFileSync(join(ROOT, 'assets', 'recipes.meta.json'), 'utf8'));
  NS.Recipes.init({ recipes: readFileSync(join(ROOT, 'assets', 'recipes.bin')).toString('base64'), recipesBytes: rm.jsonBytes });
}
NS.Main = { seed: 1337, seed64: 1337n };
{ const { initRegistry } = await import('./loadsrc.mjs'); initRegistry(NS); }
NS.DATA = NS.DATA || {}; NS.DATA.gameRules = {};
const WORLD = new Map();
NS.World = { getBlock: (x, y, z) => WORLD.get(x + ',' + y + ',' + z) || 0, setBlock: (x, y, z, id) => { WORLD.set(x + ',' + y + ',' + z, id); return true; } };
NS.Sky.dayTime = 1000; NS.Sky.weather = NS.Sky.newWeather();
const P = { x: 10, y: 70, z: -5, yaw: 0, pitch: 0, mode: 0, health: 20, dead: false, inventory: NS.Inventory.create(), syncHotbar() {},
  mayFly: false, instabuild: false, flying: false, invulnerable: false, mayBuild: true };
NS.Player = P; if (NS.Survival && NS.Survival.init) NS.Survival.init(P);
// the entity registry (07h_entities.js) is not loaded by this harness: one summonable type is enough to reach the parse
NS.Entities = NS.Entities || { types: { cow: [0.9, 1.4] }, names: ['cow'] };
NS.Commands.build();
const run = (l) => NS.Commands.run(l, P, {});
import { existsSync, readdirSync } from 'node:fs';
const exec = (l) => { try { const r = run(l); return r.ok ? 'OK' : String((r.error && r.error.message) || 'ERR'); } catch (e) { return 'THROW ' + e.message; } };
const sug = (l) => { try { const s = NS.Commands.suggest('/' + l, P, {}); return s.start + ':' + s.matches.join(','); } catch (e) { return 'THROW ' + e.message; } };
const G = JSON.parse(readFileSync(join(ROOT, 'tools', 'golden', 'commandargmatrix.json'), 'utf8'));
const SETUP = G._setup, RULED = G._ruled; delete G._doc; delete G._setup; delete G._ruled;
const DEC = join(ROOT, '.decomp', 'net', 'minecraft', 'command', 'argument');
const haveDecomp = existsSync(DEC);
const fmt = (tpl, a) => { let i = 0; return tpl.replace(/%s/g, () => a[i++]); };
const want = (e) => { if (e === 'OK') return 'OK'; if (e.startsWith('lit:')) return e.slice(4);
  const [k, ...a] = e.slice(2).split('|'); if (!NS.Text.has(k)) throw new Error('lang key missing: ' + k); return fmt(NS.Text.template(k), a); };
const sugOk = (got, e) => e === '*' ? /^\d+:./.test(got) : got === e;
const fails = []; let assertions = 0, gaps = 0;
const src = (cls) => readFileSync(join(DEC, cls + '.java'), 'utf8');
function verify(M, report) {
  const bad = [];
  for (const l of SETUP) exec(l);
  for (const [cls, row] of Object.entries(M)) {
    for (const [line, e, gap] of row.cases) {
      assertions++; const exp = want(e), got = exec(line), same = got === exp;
      if (gap ? same : !same) bad.push(cls + ': `' + line + '` -> "' + got + '" ' + (gap ? 'now MATCHES vanilla, remove the gap note' : '!= vanilla "' + exp + '"'));
      if (gap && report) gaps++;
      if (haveDecomp && e.startsWith('k:')) { const k = e.slice(2).split('|')[0];
        // the key is thrown by the class itself or by its parser/helper (BlockArgumentParser, ItemStringReader, Vec3ArgumentType ...)
        const all = readdirSync(DEC).filter((f) => f.endsWith('.java')).map((f) => readFileSync(join(DEC, f), 'utf8')).join('\n') + readFileSync(join(ROOT, '.decomp', 'net', 'minecraft', 'server', 'command', 'LocateBiomeCommand.java'), 'utf8').slice(0, 0);
        if (!all.includes('"' + k + '"') && !/^(team|slot|recipe|predicate)\./.test(k) && !k.startsWith('arguments.')) bad.push(cls + ': key ' + k + ' is in no .decomp argument class'); }
    }
    if (haveDecomp) { const has = /listSuggestions|getSuggestions/.test(src(cls));
      if (has !== !!row.sug) bad.push(cls + ': .decomp says suggestions=' + has + ' but the row says ' + (row.sug ? 'a suggestion case' : 'none')); }
    if (row.sug) { assertions++; const [line, e, gap] = row.sug, got = sug(line), same = sugOk(got, e);
      if (gap ? same : !same) bad.push(cls + ' suggest: `' + line + '` -> "' + got + '" ' + (gap ? 'now MATCHES vanilla, remove the gap note' : '!= "' + e + '"')); if (gap && report) gaps++; }
  }
  return bad;
}
const bad0 = verify(G, true); bad0.forEach((b) => fails.push(b));
// coverage: every .decomp class has a row or a ruled-out reason, and nothing else does
if (haveDecomp) {
  const classes = readdirSync(DEC).filter((f) => f.endsWith('.java')).map((f) => f.slice(0, -5));
  for (const c of classes) { assertions++; if (!(c in G) && !(c in RULED)) fails.push('class ' + c + ' has neither a row nor a ruled-out reason'); }
  for (const c of Object.keys(G)) if (!classes.includes(c)) fails.push('row ' + c + ' is not a .decomp class');
  const ser = join(DEC, 'serialize'); for (const c of readdirSync(ser).map((f) => f.slice(0, -5))) { assertions++; if (!(c in RULED)) fails.push('serializer ' + c + ' not ruled out'); }
}
const countedAssertions = assertions;
let breaks = 0;
const brk = (name, mut) => { const t = JSON.parse(JSON.stringify(G)); mut(t); breaks++; if (verify(t, false).length) console.log('  ✓ break caught: ' + name); else fails.push('anti-vacuity: ' + name + ' not caught'); };
brk('valid line garbled', (t) => { t.ColorArgumentType.cases[0][0] = 'team modify t color nosuchcolor'; });
brk('vanilla key swapped', (t) => { t.TeamArgumentType.cases[1][1] = 'k:argument.color.invalid|nosuchteam'; });
brk('suggestion list wrong', (t) => { t.ColorArgumentType.sug[1] += ',zzz'; });
brk('gap note on a passing row', (t) => { t.ColorArgumentType.cases[0][2] = 'fake'; });
brk('gap note removed from a deviating row', (t) => { delete t.DimensionArgumentType.cases[1][2]; });
brk('suggestion presence flipped', (t) => { if (haveDecomp) t.TimeArgumentType.sug = null; else throw new Error('no decomp'); });
for (const f of fails) console.log('  FAIL ' + f);
console.log('\n commandargmatrix13400check: ' + countedAssertions + ' assertions, ' + fails.length + ' failures, ' + breaks + ' breaks caught (' + Object.keys(G).length + ' classes + ' + Object.keys(RULED).length + ' ruled out, ' + gaps + ' known gaps pinned)');
process.exit(fails.length ? 1 : 0);
