# 13301 - phase lane share adapts to the claimable work

Amends `3948-phase-lane.md` (Dan, 6 Oct: one worker on phases). Dan, 5 Dec: "this shouldnt happen with 1" (the single slot went to a lane worker that
found nothing, three times, and no bug worker started for hours); "it should be adaptive at any quantity"; on 1 worker with both kinds ready: "Alternate between them".

Rules, for N worker slots (after caps), P = claimable phase candidates, B = all other claimable issues (`go.mjs claimable --split` prints `P B`):
- P = 0: no lane slot; every slot goes to normal workers.
- B = 0: up to P slots go to the lane.
- both > 0, N = 1: alternate - the lane gets the slot only if the newest worker start was not a lane run.
- both > 0, N >= 2: lane = round(N x P / (P + B)), at least 1, at most N - 1, never above P. Lane runs already up count against it.
Each lane worker claims the next phase issue itself (GitHub refuses a duplicate branch). The noclaim-phase hold stays as a backstop.
Code: `laneShare` / `laneSlots` in tools/infra/phaselane.mjs, `laneAsk` in tools/brain/brain.mjs; proof: tools/phaselanecheck.mjs.
