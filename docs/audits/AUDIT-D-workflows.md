# AUDIT-D1: .github/workflows (#12877)

Method: for each of the 15 files, `git grep -F <name>` outside the workflows, audits and archive; trigger (`on:`) and `runs-on` read from the file; commit identities read from `git log` and the code that makes commits.

| file | trigger | runner | referenced by | verdict |
|---|---|---|---|---|
| bench.yml | dispatch only | hosted | benchymlcheck, 7770 | kept (#12852 owns it, untouched) |
| brain.yml | cron, bus comment, dispatch | brain VM | brain.mjs, home.mjs, RUN.md | kept (live) |
| full-suite.yml | cron 2 h, push (pc only), dispatch | hosted / PC gpu | fullgatecheck, go.mjs | kept |
| gpu-run.yml | dispatch | PC gpurun | go.mjs gpurun, gpurunatcheck | kept |
| ipa.yml | push phone/** | macos | phone/README | kept |
| land.yml | PR label | hosted | RUN.md, lander | kept |
| localcopy.yml | dispatch | PC | land.mjs | kept |
| phone-pages.yml | push phone-web | hosted | phonewebcheck | kept |
| pilot-farm.yml | cron | brain VM | farm checks | kept |
| relay.yml | push claude/** | PC | relay.mjs, go.mjs | kept (PC step stays in #10421) |
| smoke.yml | see file | PC | smoke.mjs, ladder | kept |
| usagetest.yml | dispatch | PC | usagetest.mjs header says "the `usagetest` workflow" | kept |
| **ram-report.yml** | dispatch | PC | only pcloadcheck's ALLOWED list | **deleted** |
| **vm-cap.yml** | dispatch | PC | only pcloadcheck's ALLOWED list | **deleted** |
| vg-pregen.yml | see file | hosted | pregen-fetch, vg_pregen | kept |

brain.yml, full-suite.yml, relay.yml, smoke.yml are NOT dead: each is named by code that dispatches or reads it. Only the two manual-only PC reports had no caller (grep: no `gh workflow run`, no doc, no check but the pcloadcheck allow-list, which was updated; its breaks still catch).

## Can a workflow fail repeatedly and e-mail Dan?
Failure mails go to the actor of a scheduled/push run. Scheduled workflows: brain (cron, guarded by BRAIN_RUNNER, self-hosted: with no runner it queues, it does not fail), full-suite (cron, red opens the `master is red` issue, hosted shards), pilot-farm (cron, `if: vars.MIRROR_REPO != ''`). Push-triggered: relay (PC runner, queues), ipa (phone/** only), phone-pages (skips cleanly with exit 0 when the token is unset). Not measurable from here: the live Actions run history (no API access in this workspace). Left: confirm in the Actions tab that no workflow shows a red streak; if one does, Dan's Settings > Notifications > Actions "failed workflows only" can be switched off.

## Personal e-mail on lander commits
Found: 130 of the last 300 commits carry `user@invalid.invalid` (all "GitHub land #n" merges and "merge master into ..." heal commits from today). Two causes:
1. `POST /git/commits` in landheal.mjs, farmship.mjs, go.mjs (takeover), orphan.mjs, salvage.mjs passed no author/committer, so GitHub stamped the token owner's address. FIXED: a `BOT` identity (`lander@mclite.invalid`) defined in and spread into all five; `tools/botidentitycheck.mjs` fails on any new POST without it and proves it (3 breaks caught).
2. `PUT /pulls/n/merge` (land.mjs:116) takes no author field; GitHub uses the account's e-mail. Not fixable in code: needs Dan's GitHub setting Settings > Emails > "Keep my email addresses private" (then the noreply address is used). Existing history keeps the address (rewriting master is out of scope).

left: the Actions-history check above; Dan's e-mail privacy setting (item 2).
