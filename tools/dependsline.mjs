// tools/dependsline.mjs - #12872: `go.mjs depends --issue N --on M` appends "Depends on: #M". Refuse N==M (a self-dependency
// holds the issue forever, seen on #10620) and a line already present (seen 3x on #11467). Returns {body} or {skip, why}.
export function addDepends(body, n, m) {
  const N = String(n).replace('#', '').trim(), M = String(m).replace('#', '').trim();
  if (!/^\d+$/.test(N) || !/^\d+$/.test(M)) return { skip: true, why: 'issue numbers must be digits' };
  if (N === M) return { skip: true, why: `#${N} cannot depend on itself` };
  const b = body || '';
  if (new RegExp(`^\\s*Depends on:\\s*#${M}\\b`, 'mi').test(b)) return { skip: true, why: `#${N} already depends on #${M}` };
  return { body: `${b}\n\nDepends on: #${M}` };
}
