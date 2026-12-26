# AUDIT-A-open (#12872, 30 Nov 2026, part of #11464)

Measured through the GitHub API (65 open issues; closed list capped at 3000 by the API page, so closed-state lookups for very old numbers read "?").

## Done
- Deleted 8 labels with 0 issues (open+closed) and no reference in tools/, .github/, RUN.md or src/ as a label: accessibility, documentation, duplicate, good first issue, help wanted, invalid, question, wontfix (GitHub defaults; recreate with `gh label create` if wanted).
- Kept the other 0-use labels (ask-dan, gate, needs-java, verifier-change, queued-family) because code names them (noclaimreleasecheck, queuegate, envgapclear, reviewercheck, autorebase).
- Closed #11344 (request, `req:done`, answered; deeper audit lives in #11464).
- Milestones: 00 INFRA(1), 01 BUGS(2), 02 G7 .. 21 G27 are in phase order; 02..21 hold 0 open issues. 51 open in 01 BUGS, 3 in 00 INFRA, 11 with none (bus 12990, 11774, 11467, 11464, 11344, 11338, 10620, 10352, 5003, 4297, 2089). Trackers/data-holders with no milestone is intended; #11774 (AUDIT-MAP) and #11467 should get 01 BUGS.

## Findings (not fixed here; each needs a decision or a real-path proof)
1. Stale `blocked`: #7810 depends on #7807 (CLOSED) and #10421 depends on #10420 (CLOSED), so the dependency no longer blocks; the labels stay because of 3 no-code hand-offs (#7810) and a physical PC step (#10421). Not stale for Dan, see below.
2. #10620 carries "Depends on: #10620" (self-dependency) and #11467 repeats "Depends on: #10620" three times. Harmless to the queue but `go.mjs depends` should refuse self and duplicate lines (file as a unit; not built here).
3. `handoff-blocked` on #12863, #12864, #11467, #10421: all four were handed off with real partial work except #11467 (no work, held on FINAL GATE #10620, correct). #12863/#12864 are being continued by #12942/#12950; the label should clear once those exist.
4. Trackers whose children are all closed: #9186 (9/9), #9187 (28/28), #8912 (8/8), #10620 (19/19, it is the gate: leave). #8912's last commander note says "safe to close when #10421 closes". #9186/#9187/#9188 must NOT be closed on child state alone: `tools/mobproof/out/{hitbox,step}.json` are generated and absent in this clone, and the 14 Nov baseline in #11464 Track E says 0/91 hitbox, 26/91 step. Needs one worker run of mobproof against the real out dir before closing.
5. Branches: `work/12866-...` and `wip/work/12850-...` belong to CLOSED issues (delete after confirming merged: `git branch -r --merged origin/master`). Others (11467, 11774, 12863, 12864, 12867, 12868, 12870-12874) have live issues. Sprawl otherwise small (21 remote branches; store/golden size is Track D).
6. `needs-rebase` 26 and `master-red` 74 and `red-check` 500+ uses are closed-issue history, not stale open labels.

## Really Dan's (case for each)
- #10421 PC retire: physical, needs elevated run of `tools/infra/pcretire-script.mjs` then `pcverify`; no hosted worker can do it.
- #7856 git popups: the Windows Credential Manager clean-up is on his PC (docs/decisions/7856-no-git-popups.md).
- #143, #7810, #8091 phone app: the visual re-skin and the chat screen need his eyes on the device; #7810 owes Home layout, Runs filters, onboarding.
- #142 one source of truth: his decision on retiring Projects\_status hand-offs.
- #2089 PLAYTEST on the real GPU: needs his GPU (RUN-GPU-CHECKS.cmd).
- #8898 WORKER INCENTIVE: a prompt rewrite changing what workers are rewarded for; his policy, with before/after eval runs.
- #1907 C2ME-0 umbrella, #10620 FINAL GATE: sign-offs.
- #11338 questions to Dan, #8912 umbrella (close with #10421), #7768 (needs a host with logged-in claude: infra, not Dan strictly).
- Data-holders never to close: #5003, #4297, #10352, #12990.

left: reading closed issues (that is #12871); label usage on closed issues older than the API page cap; mobproof out-dir measurement for #9186-#9188.
