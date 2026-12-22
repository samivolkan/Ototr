import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeReviewText, reviewRiskSignals, suggestedReviewTask } from '../supabase/functions/_shared/review-risk.ts';

test('Turkish case and diacritics are normalized', () => {
  assert.equal(normalizeReviewText('İADE, ŞİKÂYET IŞIK'), 'iade sikayet isik');
});
for (const [comment, signal] of [
  ['Beş yıldız ama raporda hata var', 'quality'],
  ['AVUKAT ile görüşeceğim', 'legal'],
  ['Kişisel verilerim paylaşıldı', 'privacy'],
  ['Can güvenliğim tehlikedeydi', 'safety'],
  ['Ücret iadesi istiyorum', 'financial'],
  ['Çok beklettiler', 'complaint'],
  ['Memnun kalmadım', 'complaint'],
]) test('requires review for ' + signal + ': ' + comment, () => {
  assert.ok(reviewRiskSignals(comment).includes(signal));
});
test('positive and empty comments do not trigger lexical signals', () => {
  assert.deepEqual(reviewRiskSignals('Açıklamalar çok netti, teşekkürler.'), []);
  assert.deepEqual(reviewRiskSignals('Kusursuz hizmet, sorun yaşamadım.'), []);
  assert.deepEqual(reviewRiskSignals(null), []);
});
test('multiple signals are retained', () => {
  assert.deepEqual(reviewRiskSignals('Avukat ve ücret iadesi'), ['legal', 'financial']);
});
test('task routing prioritizes legal, safety and quality', () => {
  assert.equal(suggestedReviewTask({comment:'Avukat ve raporda hata',rating:5}), 'legal');
  assert.equal(suggestedReviewTask({comment:'Can güvenliğim tehlikedeydi',rating:5}), 'crisis');
  assert.equal(suggestedReviewTask({comment:'Raporda hata var',rating:5}), 'quality');
  assert.equal(suggestedReviewTask({comment:'',rating:1}), 'complaint');
  assert.equal(suggestedReviewTask({comment:'Çok güzel',rating:5}), null);
  assert.equal(suggestedReviewTask({comment:'',rating:5,ai_analysis:{suggested_route:'legal'}}), 'legal');
});
