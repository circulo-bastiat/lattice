# #11735 net/minecraft/fluid/EmptyFluid: not ported (ruling)

EmptyFluid is vanilla's "no fluid" singleton (`Fluids.EMPTY`). Its behaviour is all constants: bucket item = air,
`canBeReplacedWith` = true, velocity = zero, tick rate 0, blast resistance 0, height 0, block state = air, isEmpty = true.

In MC-Lite a block id is a registry real state (src/02c_states.js), and the fluid answer for a state is a table lookup
filled from the `waterlogged` property and a named list of water/lava blocks. A dry state has no fluid entry, which
IS the empty answer: callers test "is this state a fluid" (0 / none) instead of calling methods on a null-object, so
no object exists to hold those constants. Each constant is already implied by that miss: no flow vector, no height,
no fluid tick scheduled, replaceable by any fluid, air as the block state.

A class would be dead code with no reachable entry point, so there is nothing to port and no stage to write.
Revisit only if fluid logic is ever restructured around Fluid objects rather than state tables.
