# AUDIT-E dims (#12879): hitbox, step, damage over the 91-mob roster

Measured on master with assets generated, through the real producers (tools/mobproofhitbox.mjs, mobstepproof.mjs, mobdamageproof.mjs), reading tools/mobproof/out/{hitbox,step,damage}.json.

| dim | pass | notCovered (per mob) | failed |
|---|---|---|---|
| step | 91/91 | 0 | 0 |
| damage | 91/91 | 91 (ruled-out wide rosters, per-source tick trace, effects) | 0 |
| hitbox | 88/91 after `node tools/referee/runhitbox.mjs` (golden is generated, never committed, D-6; without it 0/91) | 3 | 0 |

Hitbox gap: `llama_decor`, `player`, `player_slim` still carry "real-server AABB (Probe walk)" - the real-server roster (88 mobs) does not spawn them. Checks: mobproofhitboxcheck 44 breaks caught, mobstep 1, mobdamage 4.

Verdict: not all 91 green, so #9189 stays blocked until the 3 hitbox gaps are closed (own issue filed). Nothing was fixed in code in this audit.
