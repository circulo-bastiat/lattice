// tools/guisrc.mjs - #13286 (D-5): which GUI sheets build-gui takes from the 1.18.2 jar instead of the 1.13.2 one.
// Every sheet comes from 1.13.2 (1.14 redrew buttons/hotbar/hearts); 1.18.2 only where the 1.13.2 jar lacks the file.
// tools/artera13check.mjs asserts each entry here is absent from 1.13.2 (or allowlisted with a reason).
export const forcedNew = (name, titleNames) => titleNames.has(name) || name.startsWith('bp_') || name.startsWith('sp_') || name === 'be_shield_base' || name === 'spyglass_scope';
// the standalone jarNew-only blocks of build-gui (1.14+ screens)
export const NEW_ONLY = [
  'assets/minecraft/textures/gui/container/grindstone.png', 'assets/minecraft/textures/gui/container/stonecutter.png',
  'assets/minecraft/textures/gui/container/smithing.png', 'assets/minecraft/textures/gui/container/loom.png',
];
export const TITLE_PATHS = ['assets/minecraft/textures/gui/title/minecraft.png', 'assets/minecraft/textures/gui/title/edition.png', 'assets/minecraft/textures/gui/accessibility.png'];
// path -> why it exists in 1.13.2 yet is read from 1.18.2 (decoded texels differ, audited 5 Dec #13286). Rules, first match wins.
export const ALLOW = [
  [/^assets\/minecraft\/textures\/entity\/(banner|shield)\//, 'entity textures: the 1.14 re-laid-out banner/shield models (BannerBlockEntityRenderer, 1.18.2 UVs) need the 1.18.2 pixels; not a GUI sheet'],
  [/^assets\/minecraft\/textures\/entity\/shield_base\.png$/, 'entity texture, 1.14 shield model layout (see above); not a GUI sheet'],
  [/^assets\/minecraft\/textures\/gui\/title\/minecraft\.png$/, '#11228 title logo is drawn by the 1.18.2 TitleScreen from the 1.18.2 sheet (32079 texels differ from 1.13.2); owed a ruling vs D-5'],
  [/^assets\/minecraft\/textures\/gui\/title\/edition\.png$/, 'decoded texels identical in both jars (audited), 1.18.2 source harmless'],
];
export const allowReason = (path) => { const r = ALLOW.find(([re]) => re.test(path)); return r ? r[1] : null; };
