import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url), I=require('./i18n.js');
function keys(obj,prefix=''){return Object.entries(obj).flatMap(([key,val])=>val&&typeof val==='object'&&!Array.isArray(val)?keys(val,prefix+key+'.'):[prefix+key]).sort();}
test('all five language packs have exactly the same keys',()=>{
  const base=keys(I.UI_BASE['zh-CN']);
  for(const lang of I.SUPPORTED_LANGS) assert.deepEqual(keys(I.UI_BASE[lang]),base,lang);
});
