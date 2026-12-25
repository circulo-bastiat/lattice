# 14780 / 14781 - the phone app renewed, Monster as its own section, and what "done" means

Dan, 25 Dec 2026: "a full and total renewal, both design and function"; Monster "isn't just an offshoot"; "app requests being marked done but not really"; not AI slop; "more serious and less cartoony and videogamey".

- **Look**: flat, full-bleed rows and rules; system type; one muted accent per game (green MC-Lite, blue Monster); no artwork, gradients, pills or block meters (a drawn scene and block meters were built first and rejected). State colours are fixed and shared.
- **Shell**: top bar = the two games, Talk, Refresh, Settings. Each game has five tabs of its own and its own settings links. The sheet shows the app's version and whether a newer one is published.
- **Monster** (`monster.js`): Home, Plan (all passes, briefs, sign-off button at a gate), Work, Requests, Bugs, Talk, Controls. Sources: the public repo (passes/, brain/switch, `brain-state`), plus `ledger.json` and `agreement.json` on our `monster-engine` branch. Requests and bugs are mail `to: monster` with a `REQUEST:` / `BUG:` prefix, the manager's own rule. "Answered" never claims "built".
- **Live runs were blind**: work has run on the test mirror since 31 Oct while the app read the private repo. It now reads the repo in variable `MIRROR_REPO` too (never named in the app: its code is public) and lists each worker inside a pack.
- **Start commander / fixer** dispatched `brain.yml`, retired with the VM, so the buttons did nothing. They send mail now, which is what wakes a role.
- **Done**: decided by `doneVerdict` (`tools/infra/requests.mjs`), see RUN.md. A landed PR no longer closes a request.
- Proof: `phonemonstercheck` (presses every tab and settings link of both games), `requestdonecheck` (replays #14772), and the older phone checks.
