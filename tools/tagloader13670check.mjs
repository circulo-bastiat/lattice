#!/usr/bin/env node
// tagloader13670check.mjs — #13670: the tag LOADING rules vs .decomp (Tag.Builder.read/resolveEntry, JsonHelper.asString/asBoolean,
// Identifier(String), TagGroupLoader.buildGroup) in src/02t_tagclasses.js, AND the facts that make tools/taglib.mjs's simplified flattener
// (no `replace`, no `required:false`, sorted output, throws on cycle/missing) exact for the real 1.18.2 jar. Breaks its own code/data.
import { loadEngine } from './loadsrc.mjs';
import { Jar } from './jarlib.mjs';
import { requireJar } from './paths.mjs';
import { readRawTags, makeTagResolver } from './taglib.mjs';
import { readFileSync } from 'node:fs';
const D = (f) => readFileSync(new URL('../.decomp/net/minecraft/' + f, import.meta.url), 'utf8');
const REGS = ['blocks', 'items', 'fluids', 'entity_types', 'game_events'];

function classTrial(patch) {
  const f = [], chk = (c, m) => { if (!c) f.push(m); };
  const M = loadEngine({ extra: ['02t_tagclasses.js'], patch }), T = M.TagClasses;
  const rd = (j) => { const b = T.Tag.Builder.create(); b.read(j, 'p'); return b.entries.map((e) => e.entry.toString()).join(); };
  const throws = (fn) => { try { fn(); return false; } catch (e) { return true; } };
  // vanilla facts the cases below stand on (so the decomp, not memory, is the oracle)
  chk(/getAsString\(\)/.test(D('util/JsonHelper.java')) && /getAsBoolean\(\)/.test(D('util/JsonHelper.java')), 'decomp JsonHelper uses getAsString/getAsBoolean');
  chk(/\$\$0\.isJsonObject\(\)/.test(D('tag/Tag.java')) && /getBoolean\(\$\$1, "required", true\)/.test(D('tag/Tag.java')), 'decomp resolveEntry');
  // asString: a JSON number / boolean primitive is its text (Gson getAsString) - 5 is the id minecraft:5, not an error
  chk(rd({ values: [5, true, 'x'] }) === 'minecraft:5,minecraft:true,minecraft:x', 'primitive ids ' + rd({ values: [5, true, 'x'] }));
  // asBoolean: "false"/"False"/1 -> false, "TRUE" -> true (Boolean.parseBoolean); required:"false" makes the entry optional
  chk(rd({ values: [{ id: 'a', required: 'false' }, { id: '#b', required: 'FALSE' }, { id: 'c', required: 1 }, { id: 'd', required: 'TRUE' }] }) === 'minecraft:a?,#minecraft:b?,minecraft:c?,minecraft:d', 'required coercion');
  // replace as a string
  const b = T.Tag.Builder.create().addId('keep'); b.read({ replace: 'true', values: ['n'] }, 's');
  chk(b.entries.length === 1 && b.entries[0].entry.id === 'minecraft:n', 'replace:"true" clears');
  const b2 = T.Tag.Builder.create().addId('keep'); b2.read({ replace: 'no', values: ['n'] }, 's');
  chk(b2.entries.length === 2, 'replace:"no" is false');
  // non-primitive: replace / required / id as array|object|null throw, and the builder is untouched
  for (const j of [{ replace: [], values: [] }, { replace: null, values: [] }, { values: [{ id: 'a', required: {} }] }, { values: [{ id: null }] }, { values: [{}] }, { values: [[]] }, { values: [null] }]) {
    const c = T.Tag.Builder.create().addId('keep');
    chk(throws(() => c.read(j, 's')) && c.entries.length === 1, 'throws untouched ' + JSON.stringify(j));
  }
  // Identifier(String): split on the FIRST ':', empty namespace = minecraft, illegal chars throw (the whole read throws, nothing added)
  chk(rd({ values: [':x', 'a:b/c.d-e_f', '#:y'] }) === 'minecraft:x,a:b/c.d-e_f,#minecraft:y', 'identifier split ' + rd({ values: [':x'] }));
  for (const bad of ['A', 'a b', 'a:b:c', 'Ns:x', 'x:Y', '#X']) { const c = T.Tag.Builder.create(); chk(throws(() => c.read({ values: [bad] })) && c.entries.length === 0, 'illegal id ' + bad); }
  // buildGroup keeps vanilla's behaviours the packer relies on NOT happening in the jar: a cycle drops both tags (error per tag), optional missing is fine
  const L = new T.TagGroupLoader((id) => ({ 'minecraft:x': 1 })[id], 'tags/blocks');
  const g = L.load([{ id: 'minecraft:a', packName: 'p', json: { values: ['#minecraft:b'] } }, { id: 'minecraft:b', packName: 'p', json: { values: ['#minecraft:a', 'minecraft:x'] } },
    { id: 'minecraft:o', packName: 'p', json: { values: [{ id: '#minecraft:none', required: false }, { id: 'minecraft:none', required: false }, 'minecraft:x'] } }]);
  chk(g.has('minecraft:o') && g.get('minecraft:o').values.join() === '1', 'optional missing resolves');
  chk(!g.has('minecraft:a') && !g.has('minecraft:b'), 'cycle drops both');
  return f;
}

// the jar facts: what the packer ignores must be absent from the data it reads
function jarTrial(mut) {
  const f = [], chk = (c, m) => { if (!c) f.push(m); };
  const { raw } = readRawTags(new Jar(requireJar('1.18.2')), REGS);
  if (mut) mut(raw);
  chk(raw.size > 200, 'tag files read ' + raw.size);
  let refs = 0, plain = 0;
  for (const [k, j] of raw) {
    chk(!j.replace, k + ' has replace:true - the packer ignores it (vanilla clears earlier entries)');
    chk(Array.isArray(j.values), k + ' no values array');
    for (const v of j.values || []) {
      chk(typeof v === 'string', k + ' has a non-string entry ' + JSON.stringify(v) + ' (required:false is treated as present by the packer)');
      const s = typeof v === 'string' ? v : v && v.id;
      chk(typeof s === 'string' && /^#?(minecraft:)?[a-z0-9_.\/-]+$/.test(s), k + ' id outside the minecraft namespace / illegal: ' + s);
      if (typeof s === 'string' && s[0] === '#') { refs++; chk(raw.has(k.slice(0, k.indexOf('/')) + '/' + s.slice(1).replace(/^minecraft:/, '')), k + ' references the missing tag ' + s); } else plain++;
    }
    const ids = (j.values || []).filter((x) => typeof x === 'string');
    chk(new Set(ids).size === ids.length, k + ' lists an id twice (vanilla ImmutableSet keeps first-seen order; the packer sorts)');
  }
  chk(refs > 20 && plain > 1000, 'vacuous: ' + refs + ' refs, ' + plain + ' ids');
  let cyc = false; try { const r = makeTagResolver(raw); for (const k of raw.keys()) r.resolve(k); } catch (e) { cyc = true; }
  chk(!cyc, 'the real jar does not resolve (cycle or missing reference)');
  return f;
}

let bad = 0, breaks = 0;
for (const [n, r] of [['classes', classTrial(null)], ['jar', jarTrial(null)]]) if (r.length) { console.log('FAIL base ' + n, r.slice(0, 6)); bad++; }
const T02 = (a, b) => (n, t) => n === '02t_tagclasses.js' ? t.replace(a, b) : t;
for (const [p, why] of [
  [T02("return typeof v === 'boolean' ? v : String(v).toLowerCase() === 'true';", "return !!v;"), 'asBoolean = truthiness'],
  [T02("return String(v);\n  }", "return v;\n  }"), 'asString keeps numbers as numbers'],
  [T02("if (!/^[a-z0-9/._-]*$/.test(path))", "if (false)"), 'path validity removed'],
  [T02("if (!/^[a-z0-9_.-]*$/.test(ns))", "if (false)"), 'namespace validity removed'],
  [T02("ns = i >= 1 ?", "ns = i >= 0 ?"), 'empty namespace not minecraft'],
  [T02("if (json.replace !== undefined && jsonBool(json.replace, 'replace')) this.entries.length = 0;", "if (json.replace === true) this.entries.length = 0;"), 'replace only for a real boolean'],
  [T02("if (Array.isArray(e) || e.id === undefined)", "if (false)"), 'object entry without id accepted'],
]) { let r; try { r = classTrial(p); } catch (e) { r = ['threw']; } if (r.length) breaks++; else { console.log('NOT caught: ' + why); bad++; } }
for (const [m, why] of [
  [(raw) => { raw.get('blocks/logs').replace = true; }, 'replace:true in a tag'],
  [(raw) => { raw.get('blocks/logs').values.push({ id: 'minecraft:oak_log', required: false }); }, 'optional entry'],
  [(raw) => { raw.get('blocks/logs').values.push('#minecraft:nope'); }, 'missing tag reference'],
  [(raw) => { raw.get('blocks/logs').values.push('mod:thing'); }, 'foreign namespace'],
  [(raw) => { raw.get('blocks/logs').values.push(raw.get('blocks/logs').values[0]); }, 'duplicate id'],
  [(raw) => { raw.get('blocks/logs').values.push('#minecraft:logs'); }, 'self cycle'],
]) { const r = jarTrial(m); if (r.length) breaks++; else { console.log('NOT caught: ' + why); bad++; } }
console.log(bad ? 'FAIL' : 'ok', '-', breaks + ' breaks caught');
process.exit(bad ? 1 : 0);
