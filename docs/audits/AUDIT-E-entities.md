# AUDIT-E entities (#12880): non-mob entities, size and movement against the real server

Method: listed tools/referee/lockstep/*lane.mjs (fields compared with the real 1.18.2 server), tools/lockstep-*-20.mjs (engine side, "breaks caught"), tools/referee/*check.mjs and hitboxscen.mjs (size probe, mob roster only).

| entity | movement vs real server | size / pose vs real server |
|---|---|---|
| minecart, chest/furnace/hopper/tnt/spawner/command_block carts | yes: cartscen/runcart, lockstep-*minecart*, minecartrail/crash checks | NO |
| boat | yes: lockstep-boat/boatdrop/boatfall/boatfloor/boatpax/boatride | NO |
| arrow, trident | yes: arrowlane (pos,vel,gone,stuck), damage lanes | NO |
| snowball, egg, pearl, potion, xp bottle, fishing bobber | yes: lanes (pos,vel,impact,effect) | NO |
| fireball, small_fireball, dragon_fireball, wither_skull, shulker_bullet, firework_rocket | yes: lanes | NO |
| item (dropped), falling_block, tnt | yes: itemlane, falling_blocklane, tntlane | NO |
| experience_orb | yes: pos,vel,gone | NO |
| item_frame, painting | yes: pos,vel,gone/removal (no box) | NO |
| armor_stand | lockstep-armor_stand-20 + lockstepaarmorstandcheck | NO |
| lightning_bolt, area_effect_cloud | yes: lanes | NO |
| end_crystal, llama_spit, evoker_fangs, eye_of_ender (partly) | no lane except eye_of_ender | NO |
| player (wide/slim) | playerlane | crawl only (playercrawlcheck); standing/sneak/swim/sleep/elytra and slim = none |

Finding (one class): hitboxscen.mjs probes only the 91-mob roster, so no non-mob entity has a real-server width/height proof; all rely on engine tables. Movement is broadly covered. No end_crystal / llama_spit / evoker_fangs movement lane.

Filed: #13081 (non-mob hitbox probe, including missing end_crystal/llama_spit/evoker_fangs), #13082 (player dims). Nothing fixed in code in this audit.
