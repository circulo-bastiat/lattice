#!/usr/bin/env node
// guidrawproof13398check.mjs — #13398: the ported-unchecked 15_hud.js classes. REAL screens (InventoryScreen, FurnaceScreen/recipe book,
// AnvilScreen, GrindstoneScreen, widgets) must draw from the vanilla GUI texture + bitmap font (no flat panels / system font), be
// dispatched from H.draw and take input; the RULED-OUT classes (decisions/11496) must stay ruled out on paper and never get a dispatch.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const rd = f => readFileSync(join(ROOT, f), 'utf8');
const body = (s, name) => { const i = s.indexOf('H.' + name + ' = function'); if (i < 0) return ''; const m = /\n  (H\.\w+ = |\/\*\*|\/\/ ---)/.exec(s.slice(i + 10)); return s.slice(i, m ? i + 10 + m.index : i + 6000); };
const SCREENS = [ // [class, screen id, draw, texture, click, key]
  ['InventoryScreen', 'inventory', 'drawInventory', 'inventory', 'inventoryClick', null],
  ['FurnaceScreen', 'furnace', 'drawFurnace', 'furnace', 'furnaceClick', null],
  ['RecipeBookWidget (furnace/blast/smoker)', null, 'drawRecipeBook', 'recipe_book', null, null],
  ['AnvilScreen', 'anvil', 'drawAnvil', 'anvil', 'anvilClick', 'anvilKey'],
  ['GrindstoneScreen', 'grindstone', 'drawGrindstone', 'grindstone', 'grindstoneClick', null],
  ['BeaconScreen', 'beacon', 'drawBeacon', 'beacon', 'beaconClick', null],
  ['BrewingStandScreen', 'brewing', 'drawBrewing', 'brewing_stand', 'brewingClick', null],
  ['CartographyTableScreen', 'cartography', 'drawCartography', 'cartography_table', 'cartographyClick', null],
  ['CraftingScreen', 'crafting', 'drawCrafting', 'crafting_table', 'craftingClick', null],
  ['EnchantmentScreen', 'enchanting', 'drawEnchanting', 'enchanting_table', null, null],
  ['HopperScreen', 'hopper', 'drawHopper', 'hopper', 'hopperClick', null],
  ['LoomScreen', 'loom', 'drawLoom', 'loom', 'loomClick', null],
  ['SmithingScreen', 'smithing', 'drawSmithing', 'smithing', 'smithingClick', null],
  ['StonecutterScreen', 'stonecutter', 'drawStonecutter', 'stonecutter', 'stonecutterClick', null],
  ['Generic3x3ContainerScreen', 'dispenser', 'drawDispenser', 'dispenser', 'dispenserClick', null],
  ['GenericContainerScreen (chest)', 'chest', 'drawChest', 'tex', 'chestClick', null],
  ['CreativeInventoryScreen', 'creative', 'drawCreative', 'creative_tabs', 'creativeClick', null],
  ['HorseScreen', 'horse', 'drawHorse', 'horse', 'horseClick', null],
  ['SpectatorMenu (SpectatorHud)', null, 'drawSpectatorMenu', 'spectator_widgets', null, null],
];
const EDITORS = [ // [class, screen id, draw, key fn (13_input), text-helper regex]
  ['CommandBlockScreen', 'command', 'drawCommandBlock', 'commandKey', /vctext\(|g\.text\(/],
  ['JigsawBlockScreen', 'jigsaw', 'drawJigsaw', 'jigsawKey', /vtext\(|vctext\(|g\.text\(/],
  ['StructureBlockScreen', 'structure', 'drawStructure', 'structureKey', /vtext\(|vctext\(|g\.text\(/],
  ['BookEditScreen', 'book', 'drawBook', 'bookKey', /bookText\(/],
  ['BookScreen (read)', 'bookread', 'drawBookRead', null, /bookText\(/],
  ['SignEditScreen', 'sign', 'drawSignEdit', 'signKey', /g\.text\(|vtext\(|vctext\(|G\.text\(/],
  ['MerchantScreen', 'trading', 'drawTrading', null, /G\.text\(/],
  ['GameMenuScreen (pause)', 'pause', 'drawPause', null, /gp\.text\(/],
];
const RULED_OUT = ['AddServerScreen', 'BackupPromptScreen', 'ConnectScreen', 'DatapackFailureScreen', 'DemoScreen', 'DialogScreen', 'DirectConnectScreen',
  'DisconnectedScreen', 'FatalErrorScreen', 'NoticeScreen', 'OpenToLanScreen', 'OutOfMemoryScreen', 'WarningScreen', 'MultiplayerScreen', 'MultiplayerWarningScreen',
  'SocialInteractionsScreen', 'AlwaysSelectedEntryListWidget', 'ElementListWidget', 'LockButtonWidget', 'DoubleOptionSliderWidget', 'RecipeGroupButtonWidget', 'BundleTooltipComponent'];
function run(S) {
  const f = [], no = (c, m) => { if (!c) f.push(m); };
  for (const [cls, id, draw, tex, click, key] of SCREENS) {
    const b = body(S.hud, draw);
    no(b.length > 200, cls + ': ' + draw + ' missing/empty');
    no(new RegExp("g\\.blit\\(c, " + (tex === 'tex' ? 'tex' : "'" + tex + "'")).test(b), cls + ': no vanilla texture blit of ' + tex);
    no(/g\.text\(/.test(b), cls + ': no bitmap text');
    no(!/monospace|fillText|\.font\s*=/.test(b), cls + ': system font');
    no(!/^\s*c\.fillRect\(.*#(?:c6c6c6|8b8b8b)/mi.test(b), cls + ': flat placeholder panel');
    if (id) no(new RegExp("H\\.screen === '" + id + "'\\) .*H\\." + draw + '\\(c\\)').test(S.hud), cls + ': not dispatched from H.draw');
    if (click) no(S.hud.includes('H.' + click + ' = function') && new RegExp('\\bH\\.' + click + '\\(mx, my, button').test(S.hud), cls + ': ' + click + ' not defined+wired');
    if (key) no(S.hud.includes('H.' + key + ' = function') && S.inp.includes(key + '('), cls + ': ' + key + ' not wired in 13_input');
  }
  for (const [cls, id, draw, key, tx] of EDITORS) {
    const b = body(S.hud, draw);
    no(b.length > 200, cls + ': ' + draw + ' missing/empty');
    no(tx.test(b), cls + ': no bitmap text');
    no(!/monospace|fillText|\.font\s*=/.test(b), cls + ': system font');
    no(new RegExp("H\\.screen === '" + id + "'\\) H\\." + draw + '\\(c\\)').test(S.hud), cls + ': not dispatched from H.draw');
    if (key) no(S.hud.includes('H.' + key + ' = function') && S.inp.includes(key + '('), cls + ': ' + key + ' not wired in 13_input');
  }
  no(S.gui.includes('recipe_book') && S.gui.includes('furnace') && S.gui.includes('grindstone') && S.gui.includes('anvil'), 'build-gui lacks a texture');
  for (const c of RULED_OUT) {
    no(S.led.includes(c), c + ': not recorded as ruled out');
    no(!new RegExp("H\\.screen === '" + c.replace(/Screen$/, '').toLowerCase() + "'").test(S.hud), c + ': has a dispatch but is ruled out');
  }
  return f;
}
const S = { hud: rd('src/15_hud.js'), inp: rd('src/13_input.js'), gui: rd('tools/build-gui.mjs'), led: rd('docs/decisions/11496-client-gui-class-triage.md') + rd('src/15_hud.js').slice(0, 1500) };
const base = run(S);
if (base.length) { console.error('FAIL\n' + base.join('\n')); process.exit(1); }
const breaks = [
  ['hud', s => s.split("g.blit(c, 'anvil'").join("g.blit(c, 'chest'")],
  ['hud', s => s.replace("g.text(c, 'Repair & Name'", "c.font='9px monospace';c.fillText(c, 'Repair & Name'")],
  ['hud', s => s.replace("H.screen === 'furnace') H.drawFurnace(c)", "H.screen === 'furnace') 0")],
  ['hud', s => s.replace("H.screen === 'grindstone') H.drawGrindstone(c)", "H.screen === 'grindstone') 0")],
  ['hud', s => s.replace("H.grindstoneClick = function", "H.grindstoneClickX = function")],
  ['hud', s => s.replace("g.blit(c, 'inventory'", "g.blit(c, 'chest'")],
  ['inp', s => s.split('anvilKey(').join('anvilKeyX(')],
  ['led', s => s.split('DemoScreen').join('Demo')],
  ['hud', s => s + "\nif (H.screen === 'demo') H.drawDemo(c);"],
  ['hud', s => s.split("g.blit(c, 'loom'").join("g.blit(c, 'chest'")],
  ['hud', s => s.replace("H.screen === 'beacon') H.drawBeacon(c)", "H.screen === 'beacon') 0")],
  ['hud', s => s.replace("H.hopperClick = function", "H.hopperClickX = function")],
  ['hud', s => s.split("g.blit(c, 'creative_tabs'").join("g.blit(c, 'chest'")],
  ['hud', s => s.replace("H.screen === 'horse') H.drawHorse(c)", "H.screen === 'horse') 0")],
  ['hud', s => s.replace("H.chestClick = function", "H.chestClickX = function")],
  ['hud', s => s.split("g.blit(c, 'spectator_widgets'").join("g.blit(c, 'widgets'")],
  ['hud', s => s.replace("H.screen === 'jigsaw') H.drawJigsaw(c)", "H.screen === 'jigsaw') 0")],
  ['hud', s => s.replace("H.screen === 'trading') H.drawTrading(c)", "H.screen === 'trading') 0")],
  ['inp', s => s.split('signKey(').join('signKeyX(')],
  ['inp', s => s.split('structureKey(').join('structureKeyX(')],
  ['hud', s => s.replace("H.drawSignEdit = function (c) {", "H.drawSignEdit = function (c) { c.font='8px monospace';")],
  ['hud', s => s.replace("H.drawBookRead = function", "H.drawBookReadX = function")],
  ['hud', s => s.replace("H.screen === 'pause') H.drawPause(c)", "H.screen === 'pause') 0")],
  ['hud', s => s.replace('gp.text(c, tt', 'c.fillText(c, tt')],
  ['hud', s => s.replace("G.text(c, 'Trades'", "c.fillText(c, 'Trades'")],
  ['hud', s => s.split("g.blit(c, 'recipe_book'").join("g.blit(c, 'inventory'")],
];
let caught = 0, total = 0;
for (const [k, fn] of breaks) { const T = { ...S, [k]: fn(S[k]) }; if (T[k] === S[k]) { console.error('no-op break: ' + fn); continue; } total++; if (run(T).length) caught++; else console.error('NOT caught: ' + fn); }
if (caught !== total || total < 8) { console.error('FAIL breaks ' + caught + '/' + total); process.exit(1); }
console.log(caught + ' breaks caught; guidrawproof13398check OK, ' + (SCREENS.length + EDITORS.length) + ' real screens, ' + RULED_OUT.length + ' ruled-out classes');
