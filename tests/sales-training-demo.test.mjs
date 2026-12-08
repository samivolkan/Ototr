import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {exercises, runExercise} from '../saha-satis/ajan-demo/exercises.mjs';

const read = path => readFileSync(new URL('../' + path,import.meta.url),'utf8');

for (const exercise of exercises) {
  test('field sales training demo · ' + exercise.title, () => {
    const result = runExercise(exercise);
    assert.equal(result.passed,true,result.error);
  });
}

test('Pages serves the sales demo separately and preserves the ERP login entry', () => {
  const demo = read('saha-satis/ajan-demo/index.html');
  assert.match(demo,/connect-src 'none'/);
  assert.doesNotMatch(demo,/erp-access|supabase/);
  assert.match(demo,/noindex, nofollow/);
  assert.match(demo,/data-view="portfoy"/);
  assert.match(demo,/ui\.mjs\?v=1\.1\.0/);
  const app = read('saha-satis/index.html');
  assert.match(app,/<title>Giriş yap/);
  const bundle = app.match(/src="\/Ototr\/(saha-satis\/assets\/app-[^"]+\.js)"/)?.[1];
  assert.ok(bundle);
  assert.match(read(bundle),/ajan-demo\//);
  const office = read('ajan-ofisi/office-stations.mjs');
  assert.match(office,/SALE:'portfoy',COO:'koordinator',GUARD:'raportor',PERF:'performans'/);
  assert.match(office,/\.\.\/saha-satis\/ajan-demo\/\?v=1\.1\.0#/);
});
