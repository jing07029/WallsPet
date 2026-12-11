import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url);
const I18N=require('./i18n.js');
const DB=require('./dialogue-bank.js');
export class PersonaError extends Error {
  constructor(code,status=400){super(code);this.code=code;this.status=status;}
}
export function normalizePetName(value,{allowEmpty=false}={}) {
  if(typeof value!=='string')throw new PersonaError('invalid_name');
  const name=value.trim();
  if((!allowEmpty&&!name)||[...name].length>24||/[\x00-\x1f\x7f]/.test(name))throw new PersonaError('invalid_name');
  return name;
}
export class DialogueStore {
  constructor(filePath,{io=fs}={}) {
    this.filePath=path.resolve(filePath);this.io=io;this.overrides={};
    try {
      if(io.statSync(this.filePath).size>524288)return;
      const data=JSON.parse(io.readFileSync(this.filePath,'utf8'));
      if(data?.version!==1)return;
      for(const lang of I18N.SUPPORTED_LANGS){
        const valid=new Set(DB.catalog(lang).map(v=>v.id));
        const values={};
        for(const [key,lines] of Object.entries(data.overrides?.[lang]||{})){
          if(!valid.has(key)||!Array.isArray(lines))continue;
          try{const clean=this.lines(lines);if(clean.length)values[key]=clean;}catch{}
        }
        if(Object.keys(values).length)this.overrides[lang]=values;
      }
    }catch{}
  }
  language(lang){if(!I18N.SUPPORTED_LANGS.includes(lang))throw new PersonaError('invalid_language');return lang;}
  category(lang,id){const item=DB.catalog(this.language(lang)).find(v=>v.id===id);if(!item)throw new PersonaError('invalid_category');return item;}
  lines(lines){
    if(!Array.isArray(lines)||lines.length>100)throw new PersonaError('invalid_lines');
    return lines.map(line=>{
      if(typeof line!=='string'||[...line].length>240||/[\r\n\x00-\x08\x0b-\x1f\x7f]/.test(line))throw new PersonaError('invalid_lines');
      return line.trim();
    }).filter(Boolean);
  }
  data(){return {version:1,overrides:structuredClone(this.overrides)};}
  snapshot(lang){
    this.language(lang);
    return {...this.data(),lang,categories:DB.catalog(lang).map(item=>({...item,
      effectiveLines:(this.overrides[lang]?.[item.id]||item.lines).slice(),custom:Boolean(this.overrides[lang]?.[item.id]?.length)}))};
  }
  persist(next){
    const contents=JSON.stringify({version:1,overrides:next},null,2)+'\n';
    if(Buffer.byteLength(contents)>524288)throw new PersonaError('library_too_large',413);
    const temp=this.filePath+'.tmp';
    try{
      this.io.writeFileSync(temp,contents,{encoding:'utf8',mode:0o600});
      this.io.renameSync(temp,this.filePath);
    }catch{
      try{this.io.unlinkSync(temp);}catch{}
      throw new PersonaError('save_failed',500);
    }
    this.overrides=next;
  }
  set(lang,id,lines){
    this.category(lang,id);const clean=this.lines(lines),next=structuredClone(this.overrides);
    if(clean.length){if(!next[lang])next[lang]={};next[lang][id]=clean;}
    else if(next[lang])delete next[lang][id];
    this.persist(next);return {fallback:clean.length===0,...this.snapshot(lang)};
  }
  reset(lang,id){
    if(lang)this.language(lang);if(id)this.category(lang,id);
    const next=structuredClone(this.overrides);
    if(id){if(next[lang])delete next[lang][id];}
    else if(lang)delete next[lang];
    else {this.persist({});return this.data();}
    this.persist(next);return this.data();
  }
}
