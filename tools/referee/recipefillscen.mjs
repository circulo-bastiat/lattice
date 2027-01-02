// recipefillscen.mjs — #13705: the PLACE-RECIPE referee pack. Shared by runrecipefill.mjs (the real 1.18.2 server: a growbot player
// with its own inventory screen open (syncId 0) sends Craft Recipe Request packets, ServerPlayNetworkHandler.onCraftRequest ->
// PlayerScreenHandler.fillInputSlots -> InputSlotFiller) and recipefillrefcheck.mjs (the engine's RB.fill on the same inventory).
// inv: { container-slot: [item, count, snbt?] } (0-8 hotbar, 9-35 main, 'off' = offhand); steps: [[recipe id, shift]] in order.
// Judged: the inventory after every step, slot by slot (the 2x2 grid is not NBT; what left the inventory is what is in the grid).
const ENCH = '{Enchantments:[{id:"unbreaking",lvl:1}]}';
export const SCEN = [
  { id: 'table_single', inv: { 0: ['oak_planks', 20] }, steps: [['crafting_table', false]] },
  { id: 'table_shift', inv: { 0: ['oak_planks', 10] }, steps: [['crafting_table', true]] },
  { id: 'table_twice', inv: { 0: ['oak_planks', 20] }, steps: [['crafting_table', false], ['crafting_table', false]] },
  { id: 'table_thrice', inv: { 0: ['oak_planks', 20] }, steps: [['crafting_table', false], ['crafting_table', false], ['crafting_table', false]] },
  { id: 'table_mixed_planks', inv: { 0: ['oak_planks', 2], 1: ['spruce_planks', 2] }, steps: [['crafting_table', false]] },
  { id: 'table_short', inv: { 0: ['oak_planks', 3] }, steps: [['crafting_table', false]] },
  { id: 'table_offhand_only', inv: { off: ['oak_planks', 8] }, steps: [['crafting_table', false]] },
  { id: 'table_enchanted', inv: { 0: ['oak_planks', 8, ENCH] }, steps: [['crafting_table', false]] },
  { id: 'table_named', inv: { 0: ['oak_planks', 8, '{display:{Name:\'"x"\'}}'] }, steps: [['crafting_table', false]] },
  { id: 'table_tagged_first', inv: { 0: ['oak_planks', 5, '{Foo:1}'], 1: ['oak_planks', 5] }, steps: [['crafting_table', false]] },
  { id: 'table_main_after_hotbar', inv: { 5: ['oak_planks', 4], 20: ['oak_planks', 4] }, steps: [['crafting_table', true]] },
  { id: 'stick_single', inv: { 0: ['oak_planks', 10] }, steps: [['stick', false]] },
  { id: 'stick_shift', inv: { 0: ['oak_planks', 7] }, steps: [['stick', true]] },
  { id: 'switch_recipe', inv: { 0: ['oak_planks', 16] }, steps: [['stick', false], ['crafting_table', false]] },
  { id: 'switch_shift', inv: { 0: ['oak_planks', 16] }, steps: [['stick', true], ['crafting_table', true]] },
  { id: 'cap_shift_then_single', inv: { 0: ['oak_planks', 64], 1: ['oak_planks', 64] }, steps: [['crafting_table', true], ['crafting_table', false]] },
  { id: 'shapeless_log', inv: { 3: ['oak_log', 5] }, steps: [['oak_planks', true]] },
  { id: 'shapeless_log_single', inv: { 3: ['oak_log', 5] }, steps: [['oak_planks', false], ['oak_planks', false]] },
  { id: 'two_stacks_one_ingredient', inv: { 0: ['oak_planks', 3], 1: ['oak_planks', 3] }, steps: [['crafting_table', true]] },
  { id: 'full_inventory_swap', inv: Object.assign({ 0: ['oak_planks', 64] }, Object.fromEntries(Array.from({ length: 35 }, (_, i) => [i + 1, ['cobblestone', 64]]))), steps: [['stick', false], ['crafting_table', false]] },
  // a failed matcher pass must hand the grid back; these only differ from a blind matcher through that (the taken stacks are filtered again in fillInputSlot)
  { id: 'fail_returns_enchanted', inv: { 0: ['oak_planks', 2], 1: ['oak_planks', 4, ENCH] }, steps: [['stick', false], ['crafting_table', false]] },
  { id: 'fail_returns_offhand', inv: { 0: ['oak_planks', 2], off: ['oak_planks', 4] }, steps: [['stick', false], ['crafting_table', false]] },
];
