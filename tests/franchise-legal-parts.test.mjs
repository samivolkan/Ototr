import test from 'node:test';
import assert from 'node:assert/strict';
import {splitLegalParts} from '../gm-franchise/legal-parts.mjs';

test('numbered subclauses are separate and amounts remain intact',()=>{
  assert.deepEqual(splitLegalParts('5','5.1 ERP 5.000 USD. 5.2 Royalty 12.000 TL. 5.3 Süre.'),[
    {id:'5.1',text:'ERP 5.000 USD.'},{id:'5.2',text:'Royalty 12.000 TL.'},{id:'5.3',text:'Süre.'}]);
});
test('unnumbered and repeated subclauses retain their text',()=>{
  assert.deepEqual(splitLegalParts('5','Metin.'),[{id:'5',text:'Metin.'}]);
  assert.deepEqual(splitLegalParts('5','5.1 İlk 5.1 İkinci 5.2 Son'),[
    {id:'5.1',text:'İlk İkinci'},{id:'5.2',text:'Son'}]);
});
test('cross references do not create subclauses',()=>{
  assert.deepEqual(splitLegalParts('6','6.1 İlk. 6.2 Sonuç. 6.7 Anlaşma yoksa 6.1 ve 6.2 geçerlidir. Madde 6.4 uygulanır.'),[
    {id:'6.1',text:'İlk.'},{id:'6.2',text:'Sonuç.'},
    {id:'6.7',text:'Anlaşma yoksa 6.1 ve 6.2 geçerlidir. Madde 6.4 uygulanır.'}]);
});
