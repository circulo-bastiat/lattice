# #11888 perf-regression false positive

PR #11876 (fd1f13895) changes only comments in src/ (plus docs and tools/classmap.json). No executable code changed, so the reported low/micro slowdowns are runner noise.
