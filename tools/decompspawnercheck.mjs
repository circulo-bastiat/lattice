// #12864: .decomp comparison, mob spawner (MobSpawnerLogic.java vs 07zs_spawner.js / 07l_spawn.js tickSpawner / 07c_blockentity.js).
import fs from 'fs';
const java = fs.readFileSync('.decomp/net/minecraft/world/MobSpawnerLogic.java', 'utf8');
const sp = fs.readFileSync('src/07zs_spawner.js', 'utf8');
const sw = fs.readFileSync('src/07l_spawn.js', 'utf8');
const be = fs.readFileSync('src/07c_blockentity.js', 'utf8');
export const ROWS = [
  ['int spawnDelay = 20;', /e\.delay = 20;/, be],
  ['int minSpawnDelay = 200;', /e\.minDelay = 200;/, be],
  ['int maxSpawnDelay = 800;', /e\.maxDelay = 800;/, be],
  ['int spawnCount = 4;', /e\.count = 4;/, be],
  ['int maxNearbyEntities = 6;', /e\.maxNearbyEntities = 6;/, be],
  ['int requiredPlayerRange = 16;', /e\.requiredPlayerRange = 16;/, be],
  ['int spawnRange = 4;', /e\.spawnRange = 4;/, be],
  ['1000.0F / ((float)this.spawnDelay + 200.0F)', /Math\.fround\(1000 \/ \(delay \+ 200\)\) \) % 360|Math\.fround\(1000 \/ \(delay \+ 200\)\)\) % 360/, sp],
  ['this.spawnDelay == -1', /if \(e\.delay === -1\) e\.delay = max <= min/, sw],
  ['this.minSpawnDelay + this.random.nextInt(this.maxSpawnDelay - this.minSpawnDelay)', /min \+ rnd\(max - min\)/, sw],
  ['$$1.getY() + $$0.random.nextInt(3) - 1', /var py = e\.y \+ rnd\(3\) - 1;/, sw],
  ['($$0.random.nextDouble() - $$0.random.nextDouble()) * (double)this.spawnRange', /\(NS\.EntityList\.wr\(\) - NS\.EntityList\.wr\(\)\) \* spawnRange;/, sw],
  ['if ($$14 >= this.maxNearbyEntities)', /if \(Spawn\.nearbySpawnedCount\(e, type, spawnRange\) >= maxNearby\) \{ early = true/, sw],
  ['for (int $$3 = 0; $$3 < this.spawnCount; $$3++)', /for \(var i = 0; i < count; i\+\+\)/, sw],
  ['this.spawnDelay > 0', /if \(e\.delay > 0\) \{ e\.delay--; return false; \}/, sw],
  ['(double)this.requiredPlayerRange', /dx \* dx \+ dy \* dy \+ dz \* dz >= reqRange \* reqRange/, sw],
];
const ok = (j, re, s) => java.includes(j) && re.test(s);
const bad = ROWS.filter(([j, re, s]) => !ok(j, re, s)).map(r => r[0]);
let breaks = 0;
for (const [j, re, s] of ROWS) {
  const m = re.exec(s); if (!m) continue;
  if (!ok(j, re, s.split(m[0]).join('BROKEN'))) breaks++;
}
if (bad.length) console.log('FAIL: ' + bad.join(' | '));
console.log(`${ROWS.length - bad.length} spawner rows match the decomp, ${breaks} breaks caught`);
process.exit(bad.length || breaks < ROWS.length ? 1 : 0);
