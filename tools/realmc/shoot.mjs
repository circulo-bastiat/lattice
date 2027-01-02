// shoot.mjs -- #14818: run the REAL 1.18.2 client on a private Xvfb display (software GL) and screenshot menus.
import { spawn } from 'node:child_process';
import { mkdirSync, writeFileSync, rmSync, existsSync, readFileSync } from 'node:fs';
import { createInterface } from 'node:readline';
import { resolve } from 'node:path';
import { fetchClient, ROOT, VERSION } from './fetch.mjs';

export const W = 854, H = 480;
const sleep = ms => new Promise(r => setTimeout(r, ms));

/** steps: [{ name?, clicks: [[x,y], ...], do: [[verb, ...args]], after: [keys] }] applied in order from the title screen; a step with a
 *  name is shot; returns { name: pngPath }. do verbs: click x y | key VK | type text | chat command | wait ms. `opts`: options.txt lines. */
export async function shootReal(steps, outDir, opts = []) {
  const c = await fetchClient();
  const game = resolve(ROOT, 'game'); rmSync(game, { recursive: true, force: true });
  mkdirSync(game, { recursive: true }); mkdirSync(outDir, { recursive: true });
  writeFileSync(resolve(game, 'options.txt'), ['version:2975', 'guiScale:2', 'fullscreen:false', 'narrator:0', 'lang:en_us',
    'pauseOnLostFocus:false', 'skipMultiplayerWarning:true', 'tutorialStep:none', 'soundCategory_master:0.0', 'enableVsync:false', ...opts, ''].join('\n'));
  const disp = ':' + (90 + (process.pid % 400));
  const kids = [], env = { ...process.env, DISPLAY: disp, LIBGL_ALWAYS_SOFTWARE: '1', NO_AT_BRIDGE: '1' };
  let log = '';
  try {
    kids.push(spawn('Xvfb', [disp, '-screen', '0', W + 'x' + H + 'x24', '-nolisten', 'tcp'], { stdio: 'ignore' }));
    await sleep(1500);
    const mc = spawn('java', ['-Xmx2G', '-cp', c.classpath.join(':'), c.main, '--username', 'Dev', '--version', VERSION, '--gameDir', game,
      '--assetsDir', c.assets, '--assetIndex', c.assetIndex, '--accessToken', '0', '--uuid', '0', '--userType', 'legacy',
      '--width', String(W), '--height', String(H)], { env, cwd: game });
    kids.push(mc);
    mc.stdout.on('data', d => { log += d; }); mc.stderr.on('data', d => { log += d; });
    for (let t = 0; !/textures\/atlas\/mob_effects/.test(log); t++) {
      if (t > 240 || mc.exitCode !== null) throw new Error('real client did not reach the title screen:\n' + log.slice(-3000));
      await sleep(500);
    }
    await sleep(8000);   // loading overlay fades out
    const drv = spawn('java', [new URL('./Drive.java', import.meta.url).pathname], { env, stdio: ['pipe', 'pipe', 'inherit'] });
    kids.push(drv);
    const rl = createInterface({ input: drv.stdout })[Symbol.asyncIterator]();
    const cmd = async s => { drv.stdin.write(s + '\n'); const r = await rl.next(); if (r.value !== 'ok') throw new Error('driver: ' + s); };
    const out = {};
    const key = async k => { await cmd('key ' + k); await sleep(400); };
    const act = {
      click: async (x, y) => { await cmd('click ' + x + ' ' + y); await sleep(1500); },
      key, type: async t => { await cmd('type ' + t); await sleep(400); },
      // software GL drops keys while it lags: a command counts only once the game answered it in chat (feedback is on)
      chat: async t => {
        const n = () => log.split('[CHAT]').length, was = n();
        for (let tries = 0; tries < 3; tries++) {
          await key('T'); await sleep(800); await act.type(t); await sleep(400); await key('ENTER');
          for (let i = 0; i < 30; i++) { await sleep(500); if (n() > was) return; }
        }
        await cmd('shot ' + W + 'x' + H + ' ' + resolve(outDir, 'stuck.png'));
        throw new Error('the real client never answered ' + t);
      },
      until: async re => { for (let i = 0; !new RegExp(re).test(log); i++) { if (i > 360) throw new Error('real client: no ' + re); await sleep(500); } },
      wait: ms => sleep(ms),
    };
    for (const st of steps) {
      for (const [x, y] of st.clicks || []) await act.click(x, y);
      for (const [v, ...args] of st.do || []) await act[v](...args);
      if (st.name) {
        await cmd('move 2 2'); await sleep(1200);
        out[st.name] = resolve(outDir, st.name + '.png');
        await cmd('shot ' + W + 'x' + H + ' ' + out[st.name]);
      }
      for (const k of st.after || []) { await cmd('key ' + k); await sleep(1500); }
    }
    return out;
  } finally {
    writeFileSync(resolve(outDir, 'client.log'), log);
    for (const k of kids.reverse()) k.kill('SIGKILL');
  }
}
