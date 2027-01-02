#!/usr/bin/env node
// tagclasses12910check.mjs — #12910: src/02t_tagclasses.js vs .decomp net/minecraft/tag (Tag.Builder read/build/toJson, TagGroupLoader.buildGroup, TagPacketSerializer, TagKey, constant lists).
import { loadEngine } from './loadsrc.mjs';
import { readFileSync } from 'node:fs';
const D = (f) => readFileSync(new URL('../.decomp/net/minecraft/tag/' + f + '.java', import.meta.url), 'utf8');
const names = (f) => [...D(f).matchAll(/(?:register|of)\("([a-z_/]+)"\)/g)].map((m) => m[1]);
const vt = D('Tag');
function trial(patch) {
  const M = loadEngine({ extra: ['02t_tagclasses.js'], patch });
  const T = M.TagClasses, f = [], chk = (c, m) => { if (!c) f.push(m); };
  chk(/addProperty\("replace", false\)/.test(vt), 'decomp toJson replace:false');
  const b = T.Tag.Builder.create();
  b.read({ values: ['a', { id: 'b', required: false }, '#t', { id: '#u', required: false }, 'a'] }, 'p');
  const j = b.toJson();
  chk(Object.keys(j).join() === 'replace,values' && j.replace === false, 'toJson shape');
  chk(JSON.stringify(j.values) === JSON.stringify(['minecraft:a', { id: 'minecraft:b', required: false }, '#minecraft:t', { id: '#minecraft:u', required: false }, 'minecraft:a']), 'toJson values ' + JSON.stringify(j.values));
  chk(b.entries.map((e) => e.entry.toString()).join() === 'minecraft:a,minecraft:b?,#minecraft:t,#minecraft:u?,minecraft:a', 'toString');
  // build: ImmutableSet dedup, optional missing ok, required missing -> left
  const tags = new Map([['minecraft:t', new T.Tag([2, 1])]]);
  const r = b.build((i) => tags.get(i), (i) => ({ 'minecraft:a': 1, 'minecraft:b': null })[i]);
  chk(r.right && r.right.values.join() === '1,2', 'build dedup order ' + JSON.stringify(r));
  const bad = T.Tag.Builder.create().addId('zz').addOptional('yy').addTag('nope');
  const r2 = bad.build(() => null, () => null);
  chk(r2.left && r2.left.length === 2, 'missing refs');
  // read: bad json throws and leaves the builder untouched; replace clears first
  const c = T.Tag.Builder.create().addId('keep'); let th = 0;
  try { c.read({ values: ['x', 'A B'] }); } catch (e) { th++; } try { c.read({}); } catch (e) { th++; }
  chk(th === 2 && c.entries.length === 1, 'read errors atomic');
  c.read({ replace: true, values: ['n'] }, 's'); chk(c.entries.length === 1 && c.entries[0].entry.id === 'minecraft:n', 'replace');
  // buildGroup: dependency order, cycle tolerance, missing reference drops the tag only
  const L = new T.TagGroupLoader((id) => ({ 'minecraft:x': 10, 'minecraft:y': 11 })[id], 'tags/blocks');
  const g = L.load([
    { id: 'minecraft:top', packName: 'p', json: { values: ['#minecraft:mid', 'minecraft:x'] } },
    { id: 'minecraft:mid', packName: 'p', json: { values: ['minecraft:y', { id: '#minecraft:gone', required: false }] } },
    { id: 'minecraft:cyc1', packName: 'p', json: { values: ['#minecraft:cyc2', 'minecraft:x'] } },
    { id: 'minecraft:cyc2', packName: 'p', json: { values: ['#minecraft:cyc1', 'minecraft:y'] } },
    { id: 'minecraft:broken', packName: 'p', json: { values: ['minecraft:missing'] } },
    { id: 'minecraft:more', packName: 'p', json: { values: ['minecraft:x'] } },
    { id: 'minecraft:more', packName: 'q', json: { values: ['minecraft:y'] } }]);
  chk(g.get('minecraft:top').values.join() === '11,10', 'top ' + g.get('minecraft:top').values);
  chk(!g.has('minecraft:broken') && g.get('minecraft:more').values.join() === '10,11', 'broken/more');
  chk(!g.has('minecraft:cyc1') && !g.has('minecraft:cyc2'), 'cycle: both dropped as in vanilla (a missing reference each)');
  // serializer round trip incl. multi-byte id and varint > 127
  const reg = { tags: new Map([['minecraft:e', ['a', 'b']]]), getRawId: (v) => (v === 'a' ? 5 : 1000), getEntry: (n) => ({ 5: 'a', 1000: 'b' })[n] };
  const s = T.TagPacketSerializer.serializeTags(reg), buf = s.writeBuf();
  const s2 = T.TagPacketSerializer.Serialized.fromBuf(buf);
  chk(JSON.stringify([...s2.contents]) === JSON.stringify([['minecraft:e', [5, 1000]]]), 'serializer round trip');
  chk(buf[0] === 1 && buf[buf.length - 3] === 5 && buf[buf.length - 2] === 0xE8 && buf[buf.length - 1] === 7, 'varint bytes');
  let got = null; T.TagPacketSerializer.loadTags('block', reg, s2, (k, v) => { got = [k.id, v]; });
  chk(got && got[1].join() === 'a,b', 'loadTags');
  chk(String(T.TagKey.of('entity_type', 'skeletons')) === 'TagKey[minecraft:entity_type / minecraft:skeletons]' && T.TagKey.of('x', 'a') === T.TagKey.of('x', 'minecraft:a'), 'TagKey toString/intern');
  chk(T.TagKey.stringCodecDecode('x', 'a') === null && T.TagKey.stringCodecEncode(T.TagKey.of('x', 'a')) === '#minecraft:a', 'stringCodec');
  for (const [h, file] of [['EntityTypeTags', 'EntityTypeTags'], ['GameEventTags', 'GameEventTags'], ['BiomeTags', 'BiomeTags']]) {
    const want = names(file), have = Object.keys(T[h]);
    chk(want.length > 1 && JSON.stringify(want) === JSON.stringify(have), h + ' constants ' + want.length + '/' + have.length);
  }
  return f;
}
let bad = 0, breaks = 0;
const base = trial(null); if (base.length) { console.log('FAIL base', base); bad++; }
[
  (n, t) => n === '02t_tagclasses.js' ? t.replace('{ replace: false, values:', '{ values:') : t,
  (n, t) => n === '02t_tagclasses.js' ? t.replace("if (out.indexOf(v) < 0) out.push(v);", "out.push(v);") : t,
  (n, t) => n === '02t_tagclasses.js' ? t.replace("if (json.replace !== undefined && jsonBool(json.replace, 'replace')) this.entries.length = 0;", "") : t,
  (n, t) => n === '02t_tagclasses.js' ? t.replace("if (d) d.forEach(visit);", "") : t,
  (n, t) => n === '02t_tagclasses.js' ? t.replace("'is_forest', ", "") : t,
  (n, t) => n === '02t_tagclasses.js' ? t.replace("(b & 127) << s", "(b & 63) << s") : t,
].forEach((p, i) => { let r; try { r = trial(p); } catch (e) { r = ['threw']; } if (r.length) breaks++; else { console.log('NOT caught: break ' + (i + 1)); bad++; } });
console.log(bad ? 'FAIL' : 'ok', '-', breaks + ' breaks caught');
process.exit(bad ? 1 : 0);
