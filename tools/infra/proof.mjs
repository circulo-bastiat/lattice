// #12873 AUDIT-C1: does a passing check's output SHOW that it asserted something and can fail?
// tools/suite.mjs fails a `check` stage whose output has neither an assertion count nor a "<n> breaks caught" line.
export const PROOF_RE = /\b[1-9]\d*(?: [\w-]+){0,2} breaks? caught\b|breaks caught \.+ [1-9]|\b[1-9]\d* anti-vacuity breaks\b|\b[1-9]\d* (?:planted )?(?:breaks?|mutations?|plants?) (?:caught|detected)\b|✓|\b[1-9]\d* (?:planted |deliberate )?anti-vacuity\b|\b[1-9]\d* (?:assertions?|checks?)\b(?! (?:skipped|not))|\bassertions \.+ [1-9]|\b[1-9]\d* passed\b/;
export const hasProof = (out, asserts) => !!asserts || PROOF_RE.test(out);
