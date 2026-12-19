# #12069 perf-regression d88a06adf (PR #12060): false positive
PR #12060 changes only docs/audits/classmap.md, tools/classmap.json and a new tools check + stage json. No src/ change, so engine perf cannot have moved; the delta is runner noise.
