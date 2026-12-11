import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
const G = createRequire(import.meta.url)('./pet-geometry.js');
const poses=JSON.parse(fs.readFileSync(new URL('./sheets/poses.json',import.meta.url),'utf8'));
function readSprite(file) {
    const png=fs.readFileSync(new URL('./sheets/'+file,import.meta.url));
    assert.equal(png.subarray(1,4).toString(),'PNG');
    assert.equal(png.readUInt32BE(16),720); assert.equal(png.readUInt32BE(20),480);
    assert.equal(png[24],8); assert.equal(png[25],6); assert.equal(png[28],0);
    const chunks=[]; for(let pos=8;pos<png.length;) {
      const len=png.readUInt32BE(pos); if(png.toString('ascii',pos+4,pos+8)==='IDAT') chunks.push(png.subarray(pos+8,pos+8+len)); pos+=12+len;
    }
    const raw=zlib.inflateSync(Buffer.concat(chunks)), stride=720*4, pixels=Buffer.alloc(stride*480);
    for(let y=0;y<480;y++) {
      const filter=raw[y*(stride+1)], row=raw.subarray(y*(stride+1)+1,(y+1)*(stride+1));
      for(let x=0;x<stride;x++) {
        const a=x>=4?pixels[y*stride+x-4]:0,b=y?pixels[(y-1)*stride+x]:0,c=y&&x>=4?pixels[(y-1)*stride+x-4]:0;
        const p=a+b-c,pa=Math.abs(p-a),pb=Math.abs(p-b),pc=Math.abs(p-c);
        const prediction=[0,a,b,Math.floor((a+b)/2),pa<=pb&&pa<=pc?a:pb<=pc?b:c][filter];
        assert.notEqual(prediction,undefined); pixels[y*stride+x]=(row[x]+prediction)&255;
      }
    }
    return { pixels, stride };
}
test('all new pose sprites are aligned RGBA PNGs with safe transparent borders',()=>{
  for(const pose of Object.values(poses.poses)) {
    const { pixels, stride } = readSprite(pose.file);
    let maxY=0, touchingPixels=0;
    const side = pose.file.startsWith('edge_') ? pose.file.split('_').at(-1).split('.')[0] : null;
    const cut = poses.edgeContact[side];
    for(let y=0;y<480;y++) for(let x=0;x<720;x++) {
      const alpha=pixels[y*stride+x*4+3];
      if(x===0||x===719||y===0||y===479) assert.equal(alpha,0,pose.file);
      if (side === 'left' && x < cut || side === 'right' && x >= cut) assert.equal(alpha, 0, pose.file);
      if (side && x === (side === 'left' ? cut : cut - 1) && y >= 176 && y < 396 && alpha >= 36) touchingPixels++;
      if(alpha>=36) maxY=Math.max(maxY,y+1);
    }
    assert.ok(maxY>=457&&maxY<=459,pose.file+' baseline');
    assert.equal(pose.bounds[3],maxY/480);
    if (side) assert.ok(touchingPixels > 65, pose.file + ' does not have a natural crop at the contact edge');
  }
  const width = name => poses.poses[name].bounds[2] - poses.poses[name].bounds[0];
  for (const side of ['left', 'right']) assert.ok(width('edge_peek_' + side) > width('edge_dock_' + side));
});

test('native click-through masks match the alpha of every supported pose', () => {
  const catalog = JSON.parse(fs.readFileSync(new URL('./sheets/hit-masks.json', import.meta.url),'utf8'));
  const masks = G.decodeMasks(catalog);
  assert.deepEqual(Object.keys(masks).sort(), ['rest', ...Object.keys(poses.poses)].sort());
  for (const [key, mask] of Object.entries(masks)) {
    assert.deepEqual([mask.width, mask.height], [90, 60]);
    const { pixels, stride } = readSprite(key + '.png');
    for (let y = 0; y < mask.height; y++) {
      for (let x = 0; x < mask.width; x++) {
        let sum = 0;
        for (let row = y * 8; row < (y + 1) * 8; row++) {
          let horizontal = 0;
          for (let col = x * 8; col < (x + 1) * 8; col++) horizontal += pixels[stride * row + col * 4 + 3];
          sum += Math.round(horizontal / 8);
        }
        const index = y * mask.width + x;
        const opaque = (mask.bits[index >> 2] & (1 << (index & 3))) !== 0;
        assert.equal(opaque, Math.round(sum / 8) >= 36, key + ' mask at ' + x + ',' + y);
      }
    }
  }
  assert.equal(G.hitMask(masks.rest, .5, .5, false), true);
  assert.equal(G.hitMask(masks.rest, .05, .05, false), false);
  assert.equal(G.hitMask(masks.edge_dock_left, .2, .5, false), false);
  assert.equal(G.hitMask(masks.edge_dock_right, .8, .5, false), false);
});
