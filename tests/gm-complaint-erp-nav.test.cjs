const test=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');

const source=fs.readFileSync(path.join(__dirname,'..','assets','app-core.js'),'utf8');

test('menü ve eski şikâyet bağlantısı tek bir ana sayfayı açar',()=>{
  assert.match(source,/const COMPLAINTS_PAGE='gm-sikayet\/index\.html'/);
  assert.match(source,/if\(id==='complaints'\)\{\s*window\.location\.assign\(COMPLAINTS_PAGE\)/);
  assert.match(source,/if\(initial==='complaints'\)\{\s*window\.location\.replace\(COMPLAINTS_PAGE\)/);
  assert.match(source,/if\(id==='complaints'&&!isDealerStandaloneRoute\(\)\)\{\s*window\.location\.replace\(COMPLAINTS_PAGE\)/);
  assert.doesNotMatch(source,/data-complaint-advanced|pageShell\('complaints'/);
});
