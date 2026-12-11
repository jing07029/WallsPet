import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { createRequire } from 'node:module';
import { windowsLaunchEnvironment } from './windows-launch-env.mjs';
const require=createRequire(import.meta.url);
test('all HTML inline scripts parse',()=>{
  const html=fs.readFileSync(new URL('./pet-window.html',import.meta.url),'utf8');
  for(const m of html.matchAll(/<script(?![^>]*\bsrc=)[^>]*>([\s\S]*?)<\/script>/g)) new vm.Script(m[1]);
});
test('actual generated native and embedded injection scripts parse',()=>{
  const source=fs.readFileSync(new URL('./loop-companion.mjs',import.meta.url),'utf8');
  const definitions=source.slice(source.indexOf('function projectSphere3D'),source.indexOf('async function getCandidatePorts'));
  const context=vm.createContext({ VERSION:'test',PORT:19829,THEME_PRESETS:['crystal','velvet','aurora'],USE_EMBEDDED_PET:false,
    currentPrefs:{sizePx:240,petVisible:true},PetGeometry:require('./pet-geometry.js'),I18N:require('./i18n.js'),bgScaleForBlur:()=>1 });
  vm.runInContext(definitions,context);
  for(const embedded of [false,true]) new vm.Script(context.buildInjectionScript('test',true,0.52,true,0,'crystal',true,true,embedded));
});

test('Windows theme launch fills missing proxy settings without overriding process values', async () => {
  const inherited = { https_proxy: "http://localhost:8888", HTTP_PROXY: "", SystemRoot: "C:\\Windows" };
  const env = await windowsLaunchEnvironment(inherited, async (file, args) => {
    assert.equal(file, "powershell.exe");
    assert.match(args.at(-1), /GetEnvironmentVariable\(\$key, 'User'\)/);
    assert.doesNotMatch(args.at(-1), /'HTTPS_PROXY'|'HTTP_PROXY'/);
    return { stdout: JSON.stringify({
      HTTPS_PROXY: "http://localhost:9999", HTTP_PROXY: "http://localhost:9999",
      ALL_PROXY: "http://localhost:9999", NO_PROXY: "localhost,127.0.0.1", EXTRA: "ignored"
    }) };
  });
  assert.deepEqual(env, { ...inherited, ALL_PROXY: "http://localhost:9999", NO_PROXY: "localhost,127.0.0.1" });
  assert.deepEqual(await windowsLaunchEnvironment(inherited, async () => { throw new Error("test"); }), inherited);
});
