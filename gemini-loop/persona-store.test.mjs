import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';
import { DialogueStore,normalizePetName } from './persona-store.mjs';
const require=createRequire(import.meta.url),I=require('./i18n.js'),DB=require('./dialogue-bank.js');
function temp(t){const dir=fs.mkdtempSync(path.join(os.tmpdir(),'pet-persona-'));t.after(()=>{if(path.dirname(dir)!==os.tmpdir()||!path.basename(dir).startsWith('pet-persona-'))throw new Error('unsafe temp path');fs.rmSync(dir,{recursive:true,force:true});});return path.join(dir,'custom-dialogues.json');}
test('names validate Unicode characters, whitespace and controls',()=>{
  assert.equal(normalizePetName('  小星 🌟  '),'小星 🌟');assert.equal(normalizePetName('🐱'.repeat(24)),'🐱'.repeat(24));
  assert.throws(()=>normalizePetName('🐱'.repeat(25)));assert.throws(()=>normalizePetName(' '));assert.throws(()=>normalizePetName('a\0b'));
  assert.equal(normalizePetName('',{allowEmpty:true}),'');
});
test('catalog covers all dialogue families in all five languages with equal identifiers',t=>{
  const store=new DialogueStore(temp(t)),ids=DB.catalog('zh-CN').map(v=>v.id).sort();
  for(const lang of I.SUPPORTED_LANGS){const snapshot=store.snapshot(lang);assert.deepEqual(snapshot.categories.map(v=>v.id).sort(),ids);for(const item of snapshot.categories)assert.ok(item.lines.length&&item.lines.every(v=>typeof v==='string'&&v));}
  for(const id of ['zones.head','zones.face','zones.hairpin','zones.ahoge','zones.tail','zones.body','actions.nap','actions.wakeUp','actions.edgeDock','actions.edgePeek','snacks.token','ambient.lateNight','quota.low','fortunes','ui.work.tool','ui.specialActions.wall_bonk.bubble','clips.click_wave'])assert.ok(ids.includes(id),id);
});
test('edits persist atomically, reload and empty categories fall back',t=>{
  const file=temp(t),store=new DialogueStore(file);
  store.set('zh-CN','zones.head',['你好，{name}！','  再摸摸头～  ']);
  const reloaded=new DialogueStore(file);assert.deepEqual(reloaded.overrides['zh-CN']['zones.head'],['你好，{name}！','再摸摸头～']);
  assert.equal(reloaded.set('zh-CN','zones.head',[' ','']).fallback,true);
  assert.ok(reloaded.snapshot('zh-CN').categories.find(v=>v.id==='zones.head').effectiveLines.length);
  assert.ok(!fs.existsSync(file+'.tmp'));
});
test('invalid categories, languages, types and oversized entries leave data unchanged',t=>{
  const store=new DialogueStore(temp(t));store.set('en','actions.nap',['Zzz']);const before=store.data();
  for(const args of [['xx','zones.head',['a']],['en','__proto__',['a']],['en','zones.head',[{}]],['en','zones.head',['x'.repeat(241)]],['en','zones.head',Array(101).fill('a')],['en','zones.head',['a\nb']]])assert.throws(()=>store.set(...args));
  assert.deepEqual(store.data(),before);
});
test('category, language and whole-library reset have distinct scopes',t=>{
  const store=new DialogueStore(temp(t));store.set('en','actions.nap',['sleep']);store.set('en','zones.head',['hi']);store.set('ja','actions.nap',['おやすみ']);
  store.reset('en','actions.nap');assert.equal(store.overrides.en['actions.nap'],undefined);assert.ok(store.overrides.en['zones.head']);
  store.reset('en');assert.equal(store.overrides.en,undefined);assert.ok(store.overrides.ja);
  store.reset();assert.deepEqual(store.overrides,{});
});
test('failed atomic replacement preserves both saved and in-memory dialogue data',t=>{
  const file=temp(t),store=new DialogueStore(file);store.set('en','zones.head',['old']);const before=fs.readFileSync(file,'utf8');
  const broken=new DialogueStore(file,{io:{...fs,renameSync(){throw new Error('busy');}}});
  assert.throws(()=>broken.set('en','zones.head',['new']),/save_failed/);
  assert.equal(fs.readFileSync(file,'utf8'),before);assert.deepEqual(broken.overrides.en['zones.head'],['old']);assert.ok(!fs.existsSync(file+'.tmp'));
});
test('custom dialogue selection formats names, fortunes and UI templates immediately',()=>{
  DB.setLang('zh-CN');DB.setName('星星');DB.setCustom({'zh-CN':{'zones.head':['你好{name}'],'fortunes':['星签 | {name}今天好运'],'ui.work.tool':['{name}正在忙 {n}'],'clips.click_wave':['{name}挥挥手']}});
  assert.equal(DB.pickZone('head'),'你好星星');assert.deepEqual(DB.pickFortune(),{tag:'星签',text:'星星今天好运'});
  assert.equal(DB.uiLine('work.tool','default',{n:3}),'星星正在忙 3');assert.equal(DB.pickClip('click_wave'),'星星挥挥手');
  DB.setName('月月');assert.equal(DB.pickZone('head'),'你好月月');
  DB.setCustom({'zh-CN':{'zones.head':[]}});assert.ok(DB.pickZone('head'));DB.setCustom({});DB.setName('');
});
test('a valid 240-character Unicode dialogue is preserved by both persistence and rendering',t=>{
  const store=new DialogueStore(temp(t)),line='🌟'.repeat(240);
  const result=store.set('en','zones.head',[line]);
  DB.setLang('en');DB.setCustom(result.overrides);assert.equal(DB.pickZone('head'),line);
  DB.setCustom({});DB.setLang('zh-CN');
});
