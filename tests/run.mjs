// Runner de tests zero-dep : node tests/run.mjs
const suites = [
  './test-data.mjs',
  './test-mapgen.mjs',
  './test-mapM1.mjs',
  './test-combat.mjs',
  './test-sim.mjs',
  './test-qol.mjs',
  './test-slice-rules.mjs',
  './test-convergence.mjs',
  './test-formations.mjs',
  './test-attackDetails.mjs',
  './test-moraleDetails.mjs',
];

let passed = 0, failed = 0;
const failures = [];

for (const s of suites) {
  let mod;
  try {
    mod = await import(s);
  } catch (e) {
    console.log(`\n# ${s} — ERREUR DE CHARGEMENT: ${e.message}`);
    failed++;
    failures.push([s, e]);
    continue;
  }
  console.log(`\n# ${s}`);
  for (const t of mod.tests) {
    try {
      await t.fn();
      passed++;
      console.log('  ok  ' + t.name);
    } catch (e) {
      failed++;
      failures.push([t.name, e]);
      console.log('  FAIL ' + t.name + '\n       ' + e.message);
    }
  }
}

console.log(`\n${passed} réussis, ${failed} échoués`);
if (failed > 0) {
  console.log('\nÉchecs:');
  for (const [name, e] of failures) console.log(' - ' + name + ': ' + (e.stack || e.message).split('\n').slice(0, 4).join('\n   '));
  process.exit(1);
}
