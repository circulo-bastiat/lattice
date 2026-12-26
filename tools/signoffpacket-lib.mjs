// signoffpacket-lib.mjs - #14025: the scene table and page builder for Dan's one real-client side-by-side run (#10620).
// Plain data + a pure function, so signoffpacketcheck can break the data and see it caught.
export const SEED = '3';
// one scene per pending C/G area of tools/finalgate.json. cmds are typed in the chat box (T) in BOTH real 1.18.2 and MC-Lite.
export const SCENES = [
  { id: 'client-gui', title: 'Client GUI (hotbar, hearts, chat, F3, options)',
    cmds: ['/gamemode survival', '/tp @s 0 78 0', '/give @s minecraft:diamond_sword 1', '/give @s minecraft:golden_apple 5', '/effect give @s minecraft:speed 120 1', '/damage @s 5', '/say hello side by side'],
    look: ['Hotbar: sword and apples in slots 1-2, same icons and count digits.', 'Hearts: 8 hearts left (2.5 lost), hunger bar, armor row empty.', 'Chat line shows the /say text in the same place and colour.', 'Press F3: same left/right columns. Press E: inventory looks the same. Press Esc: pause menu buttons match.'] },
  { id: 'audio', title: 'Audio (music discs, mob sounds)',
    cmds: ['/gamemode creative', '/tp @s 0 78 0', '/give @s minecraft:jukebox 1', '/give @s minecraft:music_disc_cat 1', '/summon minecraft:cow ~2 ~ ~', '/summon minecraft:zombie ~-3 ~ ~'],
    look: ['Place the jukebox and right-click it with the disc: same song, particles (notes) float up.', 'Cow moos and zombie groans: same kind of sound, similar loudness.', 'Hurt each mob once: hurt and death sounds match.'] },
  { id: 'visuals', title: 'Visuals (particles, models, lighting)',
    cmds: ['/gamemode creative', '/tp @s 0 78 0', '/time set noon', '/weather clear', '/particle minecraft:flame ~ ~1 ~3 0.3 0.3 0.3 0.02 60', '/summon minecraft:villager ~3 ~ ~', '/summon minecraft:horse ~-3 ~ ~', '/time set midnight'],
    look: ['Flames: same colour, count and rise speed.', 'Villager and horse: same shape, texture, animation.', 'Midnight: sky darkness, stars and the light on blocks match.'] },
  { id: 'rendered-content', title: 'Rendered content (banners, signs, maps, books)',
    cmds: ['/gamemode creative', '/tp @s 0 78 0', '/give @s minecraft:red_banner 1', '/give @s minecraft:oak_sign 1', '/give @s minecraft:map 1', '/give @s minecraft:writable_book 1'],
    look: ['Place the banner and the sign; write "Hello" on the sign: same letters, same position.', 'Use the map: same colours and frame.', 'Open the book: same page, buttons and text cursor.'] },
  { id: 'resource-lang', title: 'Language and resource strings',
    cmds: ['/gamemode creative', '/give @s minecraft:netherite_upgrade_smithing_template 1', '/give @s minecraft:enchanted_golden_apple 1', '/give @s minecraft:potion 1'],
    look: ['Hover each item: same name and tooltip lines.', 'Options > Language: the same list; switch to Deutsch and check the item names again.', 'Press F3+Q or open the advancements screen: titles match.'] },
  { id: 'webgpu', title: 'WebGPU backend (G: your PC)',
    cmds: ['/gamemode creative', '/tp @s 0 78 0', '/time set noon'],
    look: ['MC-Lite only: press F9 to switch to WebGPU.', 'The world must NOT be black and must look like the WebGL2 picture (compare with the screenshot).', 'Press F9 again: back to WebGL2, same picture.'] },
  { id: 'live-pc-measurement', title: 'Live frame-rate on your PC (G)',
    cmds: ['/gamemode creative', '/tp @s 0 78 0', '/time set noon'],
    look: ['MC-Lite only: press F3 and read the FPS after 20 seconds standing still, then 20 seconds flying forward.', 'Write both numbers in the note box.'] },
];
const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
export function buildPage(scenes, shots, pendingIds) {
  const rows = scenes.map((s) => `
<section id="s-${esc(s.id)}"><h2>${esc(s.title)} <small>(${esc(s.id)})</small></h2>
<p><b>Run these in both games</b> (new world, seed <code>${SEED}</code>, cheats on), one per chat line:</p>
<pre>${s.cmds.map(esc).join('\n')}</pre>
<p><b>Compare:</b></p><ul>${s.look.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>
${shots[s.id] ? `<p>MC-Lite's picture of this scene:</p><img alt="MC-Lite ${esc(s.id)}" src="data:image/jpeg;base64,${shots[s.id]}">` : '<p><i>(no screenshot)</i></p>'}
<p><label><input type="radio" name="r-${esc(s.id)}" value="pass"> Matches</label> <label><input type="radio" name="r-${esc(s.id)}" value="fail"> Differs</label>
<input class="note" id="n-${esc(s.id)}" placeholder="note (what differs, or FPS numbers)" size="50"></p></section>`).join('\n');
  return `<!doctype html><html><head><meta charset="utf-8"><title>MC-Lite sign-off packet</title>
<style>body{font:16px sans-serif;max-width:900px;margin:2em auto}img{max-width:100%;border:1px solid #888}pre{background:#eee;padding:.5em}section{border-top:2px solid #444;margin-top:1.5em}</style></head><body>
<h1>MC-Lite side-by-side sign-off (about 25 minutes)</h1>
<p>Open real Minecraft 1.18.2 and MC-Lite next to each other. Make a creative world with seed <code>${SEED}</code> in each, then do each scene below (about 3 minutes each). Tick Matches or Differs. At the end press Export and paste the lines into <code>tools/finalgate-signoff.json</code>. Only areas you ticked Matches are exported.</p>
<p>Your name: <input id="by" value=""> Date: <input id="date" type="date"></p>
${rows}
<h2>Export</h2><button onclick="exp()">Export</button><pre id="out"></pre>
<script>var IDS=${JSON.stringify(pendingIds)};document.getElementById('date').value=new Date().toISOString().slice(0,10);
function exp(){var by=document.getElementById('by').value.trim(),d=document.getElementById('date').value,o=[];
if(!by){document.getElementById('out').textContent='Type your name first.';return;}
IDS.forEach(function(id){var r=document.querySelector('input[name="r-'+id+'"]:checked');if(r&&r.value==='pass'){o.push(JSON.stringify(id)+': '+JSON.stringify({by:by,date:d,note:document.getElementById('n-'+id).value||'side-by-side match'}));}});
var f=IDS.filter(function(id){var r=document.querySelector('input[name="r-'+id+'"]:checked');return r&&r.value==='fail';});
document.getElementById('out').textContent=o.join(',\\n')+(f.length?'\\n\\n// DIFFERS (report to Claude, do not add): '+f.join(', '):'');}
</script></body></html>`;
}
