#!/usr/bin/env node
// determinismcheck.mjs — #12881 AUDIT-F3: the world is a pure function of (seed, cx, cz), and a save is idempotent.
//  1. same seed twice (same engine re-init'd, and a second fresh engine) -> byte-identical columns
//  2. a different generation order (reverse, shuffled) -> identical columns (no hidden neighbour/cache state)
//  3. single thread vs the REAL chunk.worker.js on 3 worker_threads (shuffled dispatch) -> identical
//  4. Save.encode -> decode -> encode is byte-identical (edits of every shape, both signs)
// Anti-vacuity: a different seed, a flipped block, a worker given the wrong seed, a dropped edit and a
// changed edit state must each be caught ("<n> breaks caught").
import { Worker, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { loadEngine, initRegistry, WORKER_FILES, SRC } from './loadsrc.mjs';
import { hashColumn, goldenParams } from './chunkgenprofile.mjs';

const text = (f) => readFileSync(join(SRC, f), 'utf8');
let M0;
if (!isMainThread) {
  const self = { onmessage: null, postMessage: (m, x) => parentPort.postMessage(m, x) };
  const MCL = new Function('self', "'use strict';\n" + WORKER_FILES.map(text).join('\n') + '\n' + text('workers/chunk.worker.js') + '\nreturn MCL;')(self);
  initRegistry(MCL);
  parentPort.on('message', (m) => self.onmessage({ data: m }));
  parentPort.postMessage({ t: 'boot' });
} else await main();

function rng(seed) { let s = seed >>> 0; return () => ((s = (Math.imul(s, 1664525) + 1013904223) >>> 0) / 4294967296); }
function shuffle(a, r) { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

function runPool(seed, n, list) {
  return new Promise((resolve, reject) => {
    const jobs = shuffle(list, rng(7)), out = new Map(), ws = [], busy = new Set();
    const pump = () => { for (const w of ws) if (w.ready && !busy.has(w) && jobs.length) { const j = jobs.shift(); busy.add(w); w.postMessage({ t: 'gen', id: 1, cx: j[0], cz: j[1] }); } };
    for (let i = 0; i < n; i++) {
      const w = new Worker(new URL(import.meta.url)); ws.push(w); w.on('error', reject);
      w.on('message', (m) => {
        if (m.t === 'boot') { w.postMessage({ t: 'init', seed, dim: 'overworld', gen: goldenParams(M0) }); return; }
        if (m.t === 'ready') { w.ready = true; pump(); return; }
        if (m.t === 'err') { reject(new Error('worker: ' + m.msg)); return; }
        if (m.t !== 'gen:done') return;
        busy.delete(w); out.set(m.cx + ',' + m.cz, hashColumn(m));
        if (out.size === list.length) { ws.forEach((x) => x.terminate()); resolve(out); } else pump();
      });
    }
  });
}

async function main() {
  let pass = 0, caught = 0; const fails = [];
  const ok = (c, m) => { if (c) pass++; else { fails.push(m); console.log('FAIL  ' + m); } };
  const av = (c, m) => { if (c) { caught++; console.log('   ✓ ' + m); } else { fails.push('anti-vacuity: ' + m); console.log('   x ' + m); } };
  const SEED = 20260115, R = 3;
  const area = []; for (let z = -R; z <= R; z++) for (let x = -R; x <= R; x++) area.push([x, z]);
  const key = (c) => c[0] + ',' + c[1];
  M0 = loadEngine({});
  const gen = (M, seed, order) => { M.Gen.init(seed, goldenParams(M)); const o = new Map(); for (const c of order) o.set(key(c), hashColumn(M.Gen.genColumn(c[0], c[1]))); return o; };
  const same = (a, b) => a.size === b.size && [...a].every(([k, v]) => b.get(k) === v);
  const diffs = (a, b) => [...a].filter(([k, v]) => b.get(k) !== v).map(([k]) => k);

  const base = gen(M0, SEED, area);
  ok(base.size === area.length, 'baseline has every chunk');
  ok(same(base, gen(M0, SEED, area)), '1a same engine, re-init same seed: identical');
  const M1 = loadEngine({});
  ok(same(base, gen(M1, SEED, area)), '1b a second fresh engine: identical');
  ok(same(base, gen(M0, SEED, area.slice().reverse())), '2a reverse order: identical');
  ok(same(base, gen(M0, SEED, shuffle(area, rng(3)))), '2b shuffled order: identical');
  // interleave another seed between (stale caches must not leak across Gen.init)
  gen(M0, SEED + 1, area.slice(0, 10));
  ok(same(base, gen(M0, SEED, shuffle(area, rng(9)))), '2c after generating another seed: identical');
  // sparse: a chunk generated alone equals the same chunk generated amid its neighbours
  M0.Gen.init(SEED, goldenParams(M0));
  ok(hashColumn(M0.Gen.genColumn(2, -1)) === base.get('2,-1'), '2d a chunk generated alone (cold) equals the one from the sweep');
  const pool = await runPool(SEED, 3, area);
  ok(pool.size === area.length && same(base, pool), '3 single thread == 3 real worker threads (shuffled dispatch): ' + diffs(base, pool).join(' '));

  // --- 4. save round trip ---
  const saveOk = await saveTests(ok, av);

  // --- anti-vacuity ---
  av(!same(base, gen(M0, SEED + 1, area)), 'a different seed is caught');
  const bent = new Map(base); bent.set('0,0', bent.get('0,0').replace(/./, (c) => (c === '0' ? '1' : '0')));
  av(!same(base, bent), 'one corrupted chunk hash is caught');
  M0.Gen.init(SEED, goldenParams(M0));
  const c = M0.Gen.genColumn(0, 0); c.hmap[5] += 1;
  av(hashColumn(c) !== base.get('0,0'), 'a one-step heightmap change is caught');
  const wrong = await runPool(SEED + 5, 2, area.slice(0, 6));
  av(!same(new Map([...base].filter(([k]) => wrong.has(k))), wrong), 'a worker with the wrong seed is caught');

  console.log(' assertions passed .. ' + pass);
  console.log(' failures ........... ' + fails.length);
  console.log(' ' + (caught + saveOk) + ' breaks caught');
  process.exit(fails.length ? 1 : 0);
}

async function saveTests(ok, av) {
  const ASSETS = join(SRC, '..', 'assets');
  const rb = (f) => readFileSync(join(ASSETS, f));
  const RMETA = JSON.parse(rb('block-runtime.meta.json') + ''), GMETA = JSON.parse(rb('block-geometry.meta.json') + '');
  const IMETA = JSON.parse(rb('items.meta.json') + '');
  const TILEALPHA = JSON.parse(rb('block-tiles.meta.json') + '').alpha;
  const FILES = ['00_ns.js', '01_util.js', '01b_inflate.js', '02_blocks.js', '02b_registry.js', '02c_states.js', '02g_items.js', '03_section.js', '09b_sky.js', '14d_survival.js', '14f_inventory.js', '16b_save.js'];
  const saved = globalThis.MCL;
  const fresh = () => {
    const NS = {}; globalThis.MCL = NS;
    globalThis.btoa = globalThis.btoa || ((s) => Buffer.from(s, 'binary').toString('base64'));
    globalThis.atob = globalThis.atob || ((s) => Buffer.from(s, 'base64').toString('binary'));
    const store = {};
    globalThis.localStorage = { getItem: (k) => (k in store ? store[k] : null), setItem: (k, v) => { store[k] = String(v); }, removeItem: (k) => { delete store[k]; } };
    for (const f of FILES) new Function('MCL', text(f))(NS);
    NS.Blocks.init();
    NS.Reg.init({ runtime: rb('block-runtime.bin').toString('base64'), runtimeBytes: RMETA.rawBytes, geometry: rb('block-geometry.bin').toString('base64'), geometryBytes: GMETA.rawBytes, tileAlpha: TILEALPHA });
    NS.Items.init({ items: rb('items.bin').toString('base64'), itemsBytes: IMETA.rawBytes });
    NS.World = { key: (cx, cz) => cx + ',' + cz };
    return NS;
  };
  const A = fresh();
  const st = (name, local) => A.Reg.realFirst[A.Reg.id[name]] + local;
  const P = [['stone', 0, 0, 0, 5], ['oak_stairs', 7, 1, -2, 4096], ['oak_slab', 2, -3, 7, 77], ['oak_leaves', 9, 0, 0, 12345],
    ['diamond_block', 0, -1874999, 1874999, 4095], ['oak_stairs', 3, 1874999, 1874999, 0], ['stone', 0, 0, 0, 6], ['glowstone', 0, -5, -5, 1]];
  const load = (NS, list) => { NS.Save.edits.clear(); for (const [n, l, cx, cz, i] of list) { const k = NS.World.key(cx, cz); if (!NS.Save.edits.has(k)) NS.Save.edits.set(k, { cx, cz, m: new Map() }); NS.Save.edits.get(k).m.set(i, NS.Reg.realFirst[NS.Reg.id[n]] + l); } };
  load(A, P);
  const b1 = A.Save.encode();
  const B = fresh();
  ok(B.Save.decode(b1) === true, '4a decode accepts the encoded save');
  const b2 = B.Save.encode();
  ok(b1 === b2, '4b save -> load -> save is byte-identical');
  const C = fresh(); C.Save.decode(b2);
  ok(C.Save.encode() === b1, '4c a third generation is still identical');
  // insertion order changes the BYTES (encode walks Map order; documented in the audit) but never the content
  const A2 = fresh(); load(A2, P.slice().reverse());
  const D2 = fresh(); D2.Save.decode(A2.Save.encode());
  const flat = (NS) => [...NS.Save.edits].flatMap(([k, e]) => [...e.m].map(([i, s]) => k + '/' + i + '=' + NS.Reg.names[NS.States.block[s]] + ':' + (s - NS.Reg.realFirst[NS.States.block[s]]))).sort().join('|');
  ok(flat(D2) === flat(B) && flat(B).length > 0, '4d the same edits inserted in reverse order decode to identical content');
  let n = 0;
  const q = fresh(); load(q, P.slice(1)); if (q.Save.encode() !== b1) n++;
  av(q.Save.encode() !== b1, 'a dropped edit is caught');
  const r = fresh(); load(r, P.map((e, i) => (i === 1 ? ['oak_stairs', 6, e[2], e[3], e[4]] : e))); if (r.Save.encode() !== b1) n++;
  av(r.Save.encode() !== b1, 'a changed state is caught');
  globalThis.MCL = saved;
  return 0;
}
