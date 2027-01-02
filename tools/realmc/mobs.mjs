// mobs.mjs -- #14824: controlled mob scenes for realshotcheck. The mobs and the seed are the sign-off packet's (tools/signoffpacket-lib.mjs);
// each stands with NoAI on a stone platform in the sky at frozen noon, HUD hidden, so worldgen is not in the picture.
import { SCENES, SEED } from '../signoffpacket-lib.mjs';

export { SEED };
export const MOBS = [...new Set(SCENES.flatMap(s => s.cmds).map(c => /^\/summon minecraft:(\w+)/.exec(c)?.[1]).filter(Boolean))];
export const SETUP = ['/gamerule doDaylightCycle false', '/gamerule doWeatherCycle false', '/gamerule doMobSpawning false',
  '/time set noon', '/weather clear', '/tp @s 0.5 200 0.5 0 10'];
export const PLATFORM = ['/fill -6 199 -3 6 199 10 minecraft:smooth_stone', '/setblock 0 207 4 minecraft:stone', '/tp @s 0.5 200 0.5 0 10'];   // the block at y=207 is above the frame: keeps the zombie out of the sun
// NBT pins what the real game would otherwise roll (baby, coat, villager biome); MC-Lite ignores the tags it does not know.
const NBT = 'NoAI:1b,Silent:1b,Rotation:[180f,0f],IsBaby:0b,Variant:0,VillagerData:{type:"minecraft:plains",profession:"minecraft:none",level:1}';
export const CLEAR = '/kill @e[type=!minecraft:player]';
export const summon = m => `/summon minecraft:${m} 0.5 200 4.5 {${NBT}}`;
/** Only the middle of the frame, where the mob stands, is scored. */
export const MOB_RECTS = [[227, 100, 400, 340]];

// real client, 854x480 at GUI scale 2: no saves yet, so Singleplayer opens Create New World directly.
export const TO_CREATE = [['click', 427, 236]];
export const CREATE = [['click', 267, 220], ['click', 267, 220], ['click', 587, 390], ['click', 427, 140], ['type', SEED], ['click', 587, 390], ['click', 267, 444]];
