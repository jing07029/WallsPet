import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import os from 'node:os';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { execFileSync } from 'node:child_process';
const require = createRequire(import.meta.url);
const G = require('./pet-geometry.js');
const dir = path.dirname(fileURLToPath(import.meta.url));
const dims = s => [Math.max(432, Math.round(s * 1.5) + 56), s + 104];
const screens = [{ left:0, top:0, right:1920, bottom:1040 },
  { left:-1920, top:-100, right:0, bottom:980 }, { left:1920, top:48, right:4480, bottom:1440 }];

test('visible head, feet and body reach all four work-area edges at every supported size and DPI', () => {
  for (let size = 180; size <= 340; size++) for (const scale of [1, 1.25, 1.5, 2, 2.5]) for (const work of screens) {
    const [lw,lh] = dims(size), w = Math.round(lw*scale), h = Math.round(lh*scale);
    const b = G.limits(work,size,w,h,scale), v = G.layout(size,w/scale,h/scale);
    for (const [actual,expected] of [[b.minX+v.left*scale,work.left],[b.maxX+v.right*scale,work.right],
      [b.minY+v.top*scale,work.top],[b.maxY+v.bottom*scale,work.bottom]]) assert.ok(Math.abs(actual-expected)<=1);
    const p = G.clamp(-Infinity,Infinity,b); assert.equal(p.x,b.minX); assert.equal(p.y,b.maxY);
  }
});
test('size changes preserve visible feet at the taskbar and keep the full sprite inside its screen', () => {
  for (const old of [180,200,240,280,340]) for (const next of [180,200,240,280,340]) for (const scale of [1,1.5,2]) {
    const [a,b] = dims(old).map(v=>Math.round(v*scale)), [c,d] = dims(next).map(v=>Math.round(v*scale));
    const work = screens[1], limits = G.limits(work,old,a,b,scale);
    const p = G.resize(limits.maxX,limits.maxY,old,next,a,b,c,d,work,scale);
    const v = G.layout(next,c/scale,d/scale);
    assert.ok(Math.abs(p.y+v.bottom*scale-work.bottom)<=1.5);
    assert.ok(p.x+v.right*scale<=work.right+1);
  }
});
test('small displays and orb mode produce non-inverted limits', () => {
  const b=G.limits({left:0,top:0,right:120,bottom:100},340,566,444,1);
  assert.ok(b.maxX>=b.minX && b.maxY>=b.minY);
  assert.deepEqual(G.limits(screens[0],240,52,52,1,true),{minX:0,maxX:1868,minY:0,maxY:988});
});
test('macOS embeds the same shared geometry and converts AppKit vertical origins correctly', () => {
  const mac=fs.readFileSync(path.join(dir,'floating-pet.js'),'utf8');
  const shared=mac.split('// BEGIN SHARED PET GEOMETRY')[1].split('// END SHARED PET GEOMETRY')[0];
  const context=vm.createContext({}); vm.runInContext(shared,context);
  for(const size of [180,200,240,280,340]) {
    const [w,h]=dims(size);
    assert.equal(JSON.stringify(context.PetGeometry.limits(screens[0],size,w,h,1)),JSON.stringify(G.limits(screens[0],size,w,h,1)));
  }
});
test('Windows actual geometry agrees with shared geometry for mixed-DPI monitors', {skip:process.platform!=='win32'}, () => {
  const csc=path.join(process.env.WINDIR||'C:\\Windows','Microsoft.NET','Framework64','v4.0.30319','csc.exe');
  const temp=fs.mkdtempSync(path.join(os.tmpdir(),'pet-geometry-'));
  const exe=path.join(temp,'check.exe');
  try {
    execFileSync(csc,['/nologo','/warnaserror','/target:exe','/main:HakimiFloatingPetWin.GeometryHarness',
      '/r:System.dll','/r:System.Windows.Forms.dll','/r:System.Drawing.dll','/r:System.Web.Extensions.dll',
      '/out:'+exe,path.join(dir,'floating-pet-win.cs'),path.join(dir,'geometry-harness.cs')],{windowsHide:true});
    for(const size of [180,200,240,280,340]) for(const scale of [1,1.25,1.5,2]) {
      const actual=execFileSync(exe,[String(size),String(scale)],{encoding:'utf8',windowsHide:true}).trim().split(',').map(Number);
      const [w,h]=dims(size).map(v=>Math.round(v*scale)); const b=G.limits(screens[1],size,w,h,scale);
      [b.minX,b.maxX,b.minY,b.maxY].forEach((v,i)=>assert.ok(Math.abs(v-actual[i])<=1,`${size}@${scale}: ${v} vs ${actual[i]}`));
      const edge=execFileSync(exe,[String(size),String(scale),'dock'],{encoding:'utf8',windowsHide:true}).trim().split(',');
      assert.equal(edge[0],'right');assert.equal(edge[1],'none');
      assert.equal(Number(edge[2]), G.dockTarget(screens[1],size,w,scale,'left'));
      assert.equal(Number(edge[3]), G.dockTarget(screens[1],size,w,scale,'right'));
      if (size === 240) {
        const drag = execFileSync(exe, ['240', String(scale), 'drag'], {encoding:'utf8',windowsHide:true}).trim();
        assert.equal(drag, 'False,False,True,True', 'native press motion at DPI scale ' + scale);
      }
    }
  } finally { fs.rmSync(temp,{recursive:true,force:true}); }
});
test('dock and peek share the same artwork crop on mixed-DPI monitor seams', () => {
  for (const size of [180, 201, 239, 280, 340]) {
    for (const scale of [1, 1.25, 1.5, 1.75, 2.25]) {
      const width = Math.round(dims(size)[0] * scale);
      for (const work of screens) {
        for (const side of ['left', 'right']) {
          const origin = G.dockTarget(work, size, width, scale, side);
          const crop = G.dockAnchor(size, width / scale, side) * scale;
          assert.ok(Math.abs(origin + crop - work[side]) <= 0.5);
        }
      }
    }
  }
});
