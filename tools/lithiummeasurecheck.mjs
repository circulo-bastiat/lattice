#!/usr/bin/env node
// lithiummeasurecheck.mjs — #13344 stage entry: runs lithiummeasure.mjs --check (world fingerprint identical with/without the instrumentation).
process.argv.push('--check');
await import('./lithiummeasure.mjs');
