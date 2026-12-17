import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';
const require=createRequire(import.meta.url), G=require('../gemini-loop/pet-geometry.js');
const cwd=path.dirname(path.dirname(fileURLToPath(import.meta.url))), port=19832, origin='http://127.0.0.1:19829';
const edge='C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe';
const profile=path.join(cwd,'work','part5-browser-profile'); fs.mkdirSync(profile,{recursive:true});
const child=spawn(edge,['--headless=new','--no-first-run','--no-default-browser-check','--disable-extensions','--disable-background-networking','--disable-features=BackForwardCache',
  '--remote-debugging-address=127.0.0.1','--remote-debugging-port='+port,'--user-data-dir='+profile,'about:blank'],{windowsHide:true,stdio:'ignore'});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function until(fn,label,ms=12000){const deadline=Date.now()+ms;while(Date.now()<deadline){try{const v=await fn();if(v)return v;}catch{}await sleep(80);}throw new Error('Timeout: '+label);}
class CDP {
  constructor(url){this.ws=new WebSocket(url);this.seq=0;this.pending=new Map();this.errors=[];
    this.ws.addEventListener('message',event=>{const data=JSON.parse(event.data);
      if(data.id){const p=this.pending.get(data.id);if(p){this.pending.delete(data.id);clearTimeout(p.timer);data.error?p.reject(new Error(JSON.stringify(data.error))):p.resolve(data.result);}}
      if(data.method==='Runtime.exceptionThrown')this.errors.push(data.params.exceptionDetails.exception?.description||data.params.exceptionDetails.text);
    });}
  async ready(){if(this.ws.readyState!==1)await new Promise((resolve,reject)=>{this.ws.addEventListener('open',resolve,{once:true});this.ws.addEventListener('error',reject,{once:true});});}
  call(method,params={}){return new Promise((resolve,reject)=>{const id=++this.seq,timer=setTimeout(()=>{this.pending.delete(id);reject(new Error('CDP timeout '+method));},15000);this.pending.set(id,{resolve,reject,timer});this.ws.send(JSON.stringify({id,method,params}));});}
  async eval(expression){const r=await this.call('Runtime.evaluate',{expression,awaitPromise:true,returnByValue:true});if(r.exceptionDetails)throw new Error(r.exceptionDetails.exception?.description||r.exceptionDetails.text);return r.result.value;}
}
let cdp;
let panelCdp, personaBackup;
const instrumentation = `window.petMetrics = { draws:0, pixels:0, pokes:0, hover:0 };
  const clearPetCanvas = ctx.clearRect.bind(ctx);
  ctx.clearRect = (...args) => { petMetrics.draws++; return clearPetCanvas(...args); };
  const readPetPixels = ctx.getImageData.bind(ctx);
  ctx.getImageData = (...args) => { petMetrics.pixels++; return readPetPixels(...args); };
  const pokePet = handleZonePoke;
  handleZonePoke = (...args) => { petMetrics.pokes++; return pokePet(...args); };
  const petHover = window.__petSetHover;
  window.__petSetHover = on => { petMetrics.hover++; return petHover(on); };`;
function mouseMove(x,y,buttons=0) {
  return cdp.call('Input.dispatchMouseEvent',{type:'mouseMoved',x,y,buttons});
}
async function mouseTap(x,y,clickCount=1,button='left') {
  await cdp.call('Input.dispatchMouseEvent',{type:'mousePressed',x,y,button,clickCount});
  await cdp.call('Input.dispatchMouseEvent',{type:'mouseReleased',x,y,button,clickCount});
}
async function api(url,method='GET',body){const r=await fetch(origin+url,{method,headers:{'Content-Type':'application/json'},...(body===undefined?{}:{body:JSON.stringify(body)})});if(!r.ok)throw new Error(`${method} ${url}: ${r.status}`);return r.json();}
try {
  const targets=await until(async()=>{const r=await fetch('http://127.0.0.1:'+port+'/json/list');const a=await r.json();return a.find(t=>t.type==='page');},'headless browser');
  cdp=new CDP(targets.webSocketDebuggerUrl);await cdp.ready();await cdp.call('Page.enable');await cdp.call('Runtime.enable');
  await cdp.call('Emulation.setDeviceMetricsOverride',{width:432,height:344,deviceScaleFactor:1,mobile:false});
  await cdp.call('Page.navigate',{url:origin+'/pet-window.html'});
  await until(()=>cdp.eval('typeof manifest!=="undefined" && !!manifest && !!restBitmap && typeof petBehavior!=="undefined"'),'pet assets');
  await until(()=>cdp.eval('typeof hitMasks!=="undefined" && Boolean(hitMasks.rest)'), 'cached masks');
  await cdp.eval(instrumentation);
  await cdp.eval('prefs.petVisible=true; document.body.classList.remove("orb-mode"); prefs.noSleep=true; currentWorkState="idle"; stopStroll(); transitionToRest(0);');
  await sleep(750);
  await until(()=>cdp.eval('!renderState(performance.now()).active'),'startup animation to settle',18000);
  await cdp.eval('petMetrics.draws=0;');
  const idleSince=performance.now();
  await sleep(1800);
  const fps=await cdp.eval('petMetrics.draws')*1000/(performance.now()-idleSince);
  assert.ok(fps>=11&&fps<=15.5,'idle canvas FPS: '+fps);
  await cdp.eval('prefs.petVisible=true; document.body.classList.remove("orb-mode"); prefs.noSleep=false; currentWorkState="idle"; petBehavior.state.lastActivityAt=performance.now()-600010;');
  await until(()=>cdp.eval('petBehavior.state.phase==="sleeping"'),'automatic sleep',5000);
  assert.equal(await cdp.eval('renderedRestKey'),'sleep_deep');
  await sleep(250);
  await cdp.call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync(path.join(cwd,'work','part5-sleep.png'),Buffer.from(r.data,'base64')));
  const sleepPoint=await cdp.eval(`(() => {
    for (let y=165;y<265;y+=2) if (PetGeometry.hitStage(hitMasks.sleep_deep,216,y,prefs.sizePx,innerWidth,false)) return y;
  })()`);
  assert.ok(sleepPoint);
  await mouseTap(216,sleepPoint);
  await until(()=>cdp.eval('petBehavior.state.phase==="awake"'),'click wake');
  for(const side of ['left','right']){
    await cdp.eval(`currentWorkState="idle"; prefs.noSleep=true; stopStroll(true); window.__petEdgeState({side:${JSON.stringify(side)},peeking:false,clipping:true});`);
    await sleep(220);
    assert.equal(await cdp.eval('renderedRestKey'),'edge_dock_'+side);
    await cdp.eval('window.__petSetHover(true); applyWorkState("tool"); handleTypingPulse(); execPetCmd("special", "dizzy");');
    await sleep(180);
    assert.equal(await cdp.eval('renderedRestKey'),'edge_dock_'+side);
    assert.ok(await cdp.eval('mode==="rest" && tiltDeg===0 && squashX===1 && squashY===1'));
    const staticDraws=await cdp.eval('petMetrics.draws');
    await sleep(550);
    assert.equal(await cdp.eval('petMetrics.draws'),staticDraws,'zero redraw while parked at '+side);
  }
  await cdp.eval('applyWorkState("idle"); window.__petEdgeState({side:"none",clipping:false}); setCatHoverState(true); window.__petSetViewport({left:0,top:104,right:432,bottom:279}); showBubble("边缘气泡验证", "", 0); renderQuotaPill(window.displayQuotaFixture={gemini:{bars:[{window:"5h",leftPct:86,reset:"10:20"},{window:"weekly",leftPct:19,reset:"20:10"}]},gpt:{bars:[{window:"5h",leftPct:76,reset:"12:05"},{window:"weekly",leftPct:20,reset:"22:30"}]}},0); fitChromeToViewport();');
  await sleep(100);
  const chrome=await cdp.eval(`['pet-controls','pet-bubble','quota-pill'].map(id=>{const r=document.getElementById(id).getBoundingClientRect();return {id,left:r.left,right:r.right,top:r.top,bottom:r.bottom};})`);
  for(const r of chrome){assert.ok(r.top>=104-1&&r.bottom<=279+1,JSON.stringify(r));assert.ok(r.left>=-1&&r.right<=433,JSON.stringify(r));}
  await cdp.call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync(path.join(cwd,'work','part5-edge-ui.png'),Buffer.from(r.data,'base64')));
  assert.equal(await cdp.eval('!!document.getElementById("btn-relaunch")'),false);
  const viewCases=[
    { left:0,top:0,right:432,bottom:344,position:'above-or-below' },
    { left:0,top:104,right:432,bottom:279,position:'side' },
    { left:0,top:0,right:272,bottom:279,position:'above-or-below' },
    { left:160,top:0,right:432,bottom:279,position:'above-or-below' },
  ];
  for (const view of viewCases) {
    await cdp.eval("window.__petSetViewport("+JSON.stringify(view)+")");
    await sleep(180);
    const placement=await cdp.eval(`(() => {
      const q=quotaPill.getBoundingClientRect();
      const body=PetGeometry.layout(prefs.sizePx,innerWidth,innerHeight);
      return {box:q.toJSON(), visible:!quotaPill.hasAttribute("data-no-space"),
        vertical:q.bottom<=body.top || q.top>=body.bottom,
        lateral:q.right<=body.left || q.left>=body.right,
        clickable:inputBoxes.some(box=>PetGeometry.contains(box,q.x+q.width/2,q.y+q.height/2))};
    })()`);
    assert.ok(placement.visible && placement.clickable && (placement.vertical || placement.lateral), JSON.stringify({view,placement}));
    if (view.position==='side') assert.ok(placement.lateral,JSON.stringify(placement));
    assert.ok(placement.box.left>=view.left && placement.box.right<=view.right &&
      placement.box.top>=view.top && placement.box.bottom<=view.bottom,JSON.stringify(placement));
  }
  const quotaRows=await cdp.eval(`[...quotaPill.querySelectorAll(".q-row")].map(row=>{
    const pct=row.querySelector(".q-remaining"), reset=pct.nextElementSibling, box=reset.getBoundingClientRect();
    const rowBox=row.getBoundingClientRect();
    return { provider:row.dataset.provider, pct:pct.textContent, reset:reset.textContent,
      onSameLine:Math.abs(pct.getBoundingClientRect().top-box.top)<=1, inside:box.right<=rowBox.right+1 };
  })`);
  assert.deepEqual(quotaRows.map(r=>r.provider),['gemini','gpt']);
  assert.match(quotaRows[0].pct,/19%/);
  assert.match(quotaRows[0].reset,/20:10/);
  assert.match(quotaRows[1].pct,/76%/);
  assert.match(quotaRows[1].reset,/12:05/);
  assert.ok(quotaRows.every(row=>row.onSameLine&&row.inside),JSON.stringify(quotaRows));
  await cdp.eval('window.__petSetViewport({left:160,top:130,right:270,bottom:204});');
  assert.equal(await cdp.eval('quotaPill.hasAttribute("data-no-space")'),true);
  await cdp.eval('window.__petSetViewport({left:0,top:0,right:432,bottom:344});');
  assert.equal(await cdp.eval('quotaPill.hasAttribute("data-no-space")'),false);
  // WebView2 can stop delivering mousemove when the pointer crosses another window.
  // Once the press has armed native tracking, only a host callback should be needed.
  const bridge=await cdp.call('Page.addScriptToEvaluateOnNewDocument',{source:`
    Object.defineProperty(window.chrome, "webview", {value:{
      postMessage(payload) { (window.hostMessages ||= []).push(payload); }
    }});
  `});
  await cdp.call('Page.navigate',{url:origin+'/pet-window.html'});
  await until(()=>cdp.eval('typeof pendingWinTaps!=="undefined" && Boolean(hitMasks.rest)'),'Windows bridge test renderer');
  await cdp.eval('prefs.petVisible=true; document.body.classList.remove("orb-mode"); currentWorkState="idle"; prefs.noSleep=true;');
  const downY=await cdp.eval(`(() => {
    for (let y=146;y<240;y+=2) if (PetGeometry.hitStage(hitMasks.rest,216,y,prefs.sizePx,innerWidth,false)) return y;
  })()`);
  assert.ok(downY);
  await cdp.call('Input.dispatchMouseEvent',{type:'mousePressed',x:216,y:downY,button:'left',clickCount:1});
  const press=await until(()=>cdp.eval('hostMessages.findLast(msg=>msg.type==="dragPress")'),'native press on mousedown');
  assert.equal(press.grabX,216);
  assert.equal(press.grabTop,downY);
  await cdp.eval('__petWinDragStarted('+press.pressId+');');
  assert.equal(await cdp.eval('nativeDragActive'),true);
  await cdp.call('Input.dispatchMouseEvent',{type:'mouseReleased',x:216,y:downY,button:'left',clickCount:1});
  const release=await until(()=>cdp.eval('hostMessages.findLast(msg=>msg.type==="dragRelease")'),'native drag release');
  assert.equal(release.pressId,press.pressId);
  await cdp.eval('__petDragEnd(0,true);');
  assert.equal(await cdp.eval('window.__petGetState().dragging'),false);
  await cdp.call('Page.removeScriptToEvaluateOnNewDocument',{identifier:bridge.identifier});
  await cdp.call('Page.navigate',{url:origin+'/pet-window.html?view=panel&tab=settings'});
  await until(()=>cdp.eval('!!document.querySelector("[data-opt=noSleep]")'),'settings panel');
  assert.ok(await cdp.eval('!!document.querySelector("[data-opt=edgeDockEnabled]")'));
  assert.equal((await cdp.eval('document.querySelectorAll("[data-sleep-after]").length')),3);
  await until(()=>cdp.eval('!!document.querySelector("[data-cmd=relaunch]")'),'wallpaper action in settings');
  await cdp.eval('document.querySelector("[data-tab=shortcuts]").click(); updateCdpUi(false)');
  assert.equal(await cdp.eval('qpBody.textContent.includes(tt("sc.disconnectedPort")) || !!qpBody.querySelector(".s-dot")'), false);
  assert.ok(await cdp.eval('!!qpBody.querySelector("[data-cmd=hide]")'));
  await cdp.eval('updateCdpUi(true)');
  assert.ok(await cdp.eval('!!qpBody.querySelector(".s-dot.on")'));
  await cdp.eval('updateCdpUi(false); document.querySelector("[data-tab=settings]").click()');
  assert.ok(await cdp.eval('qpBody.textContent.includes(tt("sc.disconnectedPort"))'));
  if (process.platform === 'win32') {
    await until(()=>cdp.eval('!!document.querySelector("[data-agy-startup]") && !agyStartupBusy'), 'Windows startup switch');
    assert.ok(await cdp.eval('!agyStartupError && typeof agyStartup?.enabled === "boolean"'));
  }
  await cdp.eval(`(() => {
    const originalFetch = window.fetch.bind(window);
    window.wallpaperRelaunchClicks = 0;
    window.fetch = (url, options) => {
      if (String(url).endsWith("/api/relaunch-antigravity") && options?.method === "POST") {
        window.wallpaperRelaunchClicks++;
        return Promise.resolve(new Response('{"ok":true}'));
      }
      return originalFetch(url,options);
    };
  })()`);
  for(const tab of ['shortcuts','wallpaper','settings']){
    assert.equal(await cdp.eval(`activeTab=${JSON.stringify(tab)}; renderQuickPanel(); document.querySelectorAll("[data-cmd=relaunch]").length`),tab==='settings'?1:0);
  }
  const launchButton=await cdp.eval('document.querySelector("[data-cmd=relaunch]").getBoundingClientRect().toJSON()');
  await mouseTap(launchButton.x+launchButton.width/2,launchButton.y+launchButton.height/2);
  assert.equal(await cdp.eval('wallpaperRelaunchClicks'),1);

  // Execute the actual generated embedded host on a plain same-origin document.
  await cdp.call('Emulation.setDeviceMetricsOverride',{width:900,height:700,deviceScaleFactor:1,mobile:false});
  await cdp.call('Page.navigate',{url:origin+'/health'});await sleep(250);
  const repo=path.join(cwd,'gemini-loop');
  const source=fs.readFileSync(path.join(repo,'loop-companion.mjs'),'utf8');
  const definitions=source.slice(source.indexOf('function projectSphere3D'),source.indexOf('async function getCandidatePorts'));
  const context=vm.createContext({VERSION:'test-part5',PORT:19829,THEME_PRESETS:['crystal','velvet','aurora'],USE_EMBEDDED_PET:true,
    currentPrefs:{sizePx:240,petVisible:true},PetGeometry:require(path.join(repo,'pet-geometry.js')),I18N:require(path.join(repo,'i18n.js')),bgScaleForBlur:()=>1});
  vm.runInContext(definitions,context);
  await cdp.eval(context.buildInjectionScript('part5-test',false,.52,false,0,'crystal',true,true,true));
  const frame='document.querySelector("#gemini-hakimi-pet-host iframe").contentWindow';
  await until(()=>cdp.eval(`!!document.querySelector('#gemini-hakimi-pet-host iframe') && !!${frame}.__petGetState`),'embedded renderer');
  const inPet=code=>cdp.eval(`${frame}.eval(${JSON.stringify(code)})`);
  const poseMasks=G.decodeMasks(JSON.parse(fs.readFileSync(path.join(repo,'sheets','hit-masks.json'),'utf8')));
  await until(()=>inPet('Boolean(hitMasks.rest)'),'embedded masks');
  await inPet(instrumentation);
  await inPet('prefs.petVisible=true; document.body.classList.remove("orb-mode"); prefs.noSleep=true; currentWorkState="idle"; applyPetSizeCss(prefs.sizePx); postNative({type:"setSize",size:prefs.sizePx}); postNative({type:"show"}); hideQuotaPill();');
  const size=await inPet('prefs.sizePx');
  const hostRect=()=>cdp.eval("document.getElementById('gemini-hakimi-pet-host').getBoundingClientRect().toJSON()");
  await until(async()=>(await hostRect()).height===size+104,'embedded host size');
  function posePoint(box, key, overlap=key) {
    const hits=(mask,x,y)=>G.hitStage(poseMasks[mask],x,y,size,box.width,false);
    for(let y=Math.round(50+size*.52); y<50+size*.85; y+=2) for(let x=18;x<box.width-18;x+=2){
      if(box.left+x<4||box.left+x>895) continue;
      if([key,overlap].every(mask=>hits(mask,x-3,y)&&hits(mask,x+3,y))) return [box.left+x,box.top+y];
    }
    throw new Error('No shared hit point for '+key+' / '+overlap);
  }
  const [bodyX,bodyY]=posePoint(await hostRect(),'rest');
  await mouseMove(bodyX,bodyY);
  await until(()=>inPet('catHovered'),'body hit');
  await mouseTap(bodyX,bodyY);
  assert.equal(await inPet('petMetrics.pokes'),0);
  await until(()=>inPet('petMetrics.pokes===1'),'delayed single click');
  await mouseTap(bodyX,bodyY);
  await mouseTap(bodyX,bodyY,2);
  await until(()=>inPet('quotaPill.classList.contains("show")'),'double click quota');
  await sleep(300);
  assert.equal(await inPet('petMetrics.pokes'),1);
  assert.equal(await inPet('document.body.classList.contains("panel-open")'),false);
  await mouseTap(bodyX,bodyY);
  await mouseTap(bodyX,bodyY,2);
  await until(()=>inPet('!quotaPill.classList.contains("show")'),'double click quota hide');
  await mouseTap(bodyX,bodyY,1,'right');
  const panelVisible='document.getElementById("gemini-hakimi-panel-host").style.display==="block"';
  await until(()=>cdp.eval(panelVisible),'right click opens panel');
  await mouseTap(bodyX,bodyY,1,'right');
  await until(()=>cdp.eval('!('+panelVisible+')'),'right click closes panel');
  for(const side of ['left','right']){
    const x=side==='left'?0:899;
    await inPet('notePetActivity("test",true,true); postNative({type:"dragStart",grabX:216,grabY:170});');
    for(let i=0;i<16;i++){await cdp.call('Input.dispatchMouseEvent',{type:'mouseMoved',x,y:420,buttons:1});await sleep(8);}
    await cdp.call('Input.dispatchMouseEvent',{type:'mouseReleased',x,y:420,button:'left',buttons:0,clickCount:1});
    await until(()=>inPet(`window.__petGetState().dockedSide===${JSON.stringify(side)}`),'embedded '+side+' dock');
    await until(()=>inPet(`!edgeSettling && renderedRestKey===${JSON.stringify('edge_dock_'+side)}`),'parked pose settled');
    const box=await hostRect();
    const anchor=G.dockAnchor(size,box.width,side);
    assert.ok(Math.abs(box.left+anchor-(side==='left'?0:900))<=1,'seam alignment');
    const outside=side==='left'?box.right+30:box.left-30;
    await mouseMove(outside,420);
    await until(()=>inPet('!catHovered'),'park before hover');
    const before=await inPet('petMetrics.hover');
    const [px,py]=posePoint(box,'edge_dock_'+side);
    const emptyY=box.top+45;
    await mouseMove(px,emptyY);
    assert.equal(await cdp.eval("document.querySelector('#gemini-hakimi-pet-host iframe').style.pointerEvents"),'none');
    await mouseMove(px,py);
    await until(()=>inPet('catHovered'),'embedded enters parked sprite');
    await sleep(150);
    assert.equal(await inPet('renderedRestKey'),'edge_dock_'+side);
    assert.equal((await hostRect()).left,box.left,'anchored dock');
    assert.ok(await inPet('getComputedStyle(document.getElementById("pet-controls")).display==="none"'));
    assert.ok(await inPet('!landAnim.active && tiltDeg===0 && squashX===1 && squashY===1'));
    for(let i=0;i<12;i++) await mouseMove(px,py);
    assert.equal(await inPet('petMetrics.hover'),before+1,'only one enter event');
    assert.equal(await inPet('petMetrics.pixels'),0,'no canvas readbacks');
    await mouseMove(outside,420);
    await until(()=>inPet('!catHovered'),'embedded hover leaves');
    assert.equal(await inPet('petMetrics.hover'),before+2,'only one leave event');
    await inPet('applyWorkState("tool");handleTypingPulse();execPetCmd("stroll");');
    await sleep(180);
    assert.equal(await inPet('window.__petGetState().dockedSide'),side);
    assert.equal(await inPet('mode'), 'rest');

    await inPet('prefs.noSleep=false; petBehavior.state.lastActivityAt=performance.now()-600010; markPetDirty();');
    await until(()=>inPet('renderedRestKey==="edge_sleep_'+side+'"'),'docked pet sleeps during work',5000);
    const [sx,sy]=posePoint(await hostRect(),'edge_sleep_'+side);
    await mouseMove(sx,sy);
    await until(()=>inPet('catHovered'),'sleeping sprite hit');
    assert.equal(await inPet('renderedRestKey'),'edge_sleep_'+side);
    await cdp.call('Input.dispatchMouseEvent',{type:'mousePressed',x:sx,y:sy,button:'left',clickCount:1});
    await mouseMove(sx+(side==='left'?10:-10),sy,1);
    await until(()=>inPet('nativeDragActive'),'drag manually leaves dock');
    await mouseMove(450,420,1);
    await cdp.call('Input.dispatchMouseEvent',{type:'mouseReleased',x:450,y:420,button:'left',clickCount:1});
    await until(()=>inPet('window.__petGetState().dockedSide==="none" && !nativeDragActive'),'drag leaves the edge');
    await inPet('applyWorkState("idle"); prefs.noSleep=true;');
  }
  await cdp.eval('window.__geminiHakimiLoopCleanup?.();');
  // Persona: save, live SSE, draft preservation, reset, preview, and plain-text safety.
  const beforePrefs=await api('/api/pet-prefs'),beforeDialogues=await api('/api/dialogues?data=1');
  personaBackup={prefs:beforePrefs,dialogues:beforeDialogues};
  await api('/api/pet-prefs','POST',{language:'zh-CN'});
  await cdp.call('Emulation.setDeviceMetricsOverride',{width:432,height:344,deviceScaleFactor:1,mobile:false});
  await cdp.call('Page.navigate',{url:origin+'/pet-window.html'});
  await until(()=>cdp.eval('typeof petBehavior!=="undefined"&&!!restBitmap'),'persona pet renderer');
  const created=await cdp.call('Target.createTarget',{url:origin+'/pet-window.html?view=panel&tab=persona'});
  const panelTarget=await until(async()=>{const a=await(await fetch('http://127.0.0.1:'+port+'/json/list')).json();return a.find(t=>t.id===created.targetId);},'persona panel');
  panelCdp=new CDP(panelTarget.webSocketDebuggerUrl);await panelCdp.ready();await panelCdp.call('Page.enable');await panelCdp.call('Runtime.enable');
  await panelCdp.call('Emulation.setDeviceMetricsOverride',{width:400,height:384,deviceScaleFactor:1,mobile:false});
  await until(()=>panelCdp.eval('!!document.getElementById("persona-name")'),'persona editor');
  assert.equal(await panelCdp.eval('document.querySelectorAll(".qp-tab").length'),6);
  await panelCdp.eval('document.getElementById("persona-name").value="星澜🌟";document.getElementById("persona-name").dispatchEvent(new Event("input",{bubbles:true}));document.getElementById("persona-save-name").click();');
  await until(()=>cdp.eval('characterName()==="星澜🌟"'),'name SSE to pet');
  await until(()=>panelCdp.eval('document.getElementById("qp-name").textContent==="星澜🌟"'),'name SSE to panel');
  assert.ok((await cdp.eval('document.title')).includes('星澜🌟'));
  // A locally applied adversarial display name must remain plain text everywhere.
  const attack='<img src=x onerror=x=1>';
  await panelCdp.eval(`applyPrefsFromServer({petName:${JSON.stringify(attack)}});renderPersonaPanel(true);`);
  assert.equal(await panelCdp.eval('document.getElementById("qp-name").textContent'),attack);
  assert.equal(await panelCdp.eval('Boolean(document.querySelector(".persona-form img")) || window.x===1'),false);
  await panelCdp.eval('applyPrefsFromServer({petName:"星澜🌟"});renderPersonaPanel(true);');
  await panelCdp.eval('document.getElementById("persona-category").value="zones.hairpin";document.getElementById("persona-category").dispatchEvent(new Event("change"));');
  const dialogue='{name}，试播 <img src=x onerror=x=1> 只显示文字。';
  await panelCdp.eval(`document.getElementById('persona-lines').value=${JSON.stringify(dialogue)};document.getElementById('persona-lines').dispatchEvent(new Event('input',{bubbles:true}));document.getElementById('persona-save-lines').click();`);
  await until(async()=>{const data=await api('/api/dialogues?data=1');return data.overrides?.['zh-CN']?.['zones.hairpin']?.[0]===dialogue;},'dialogue persistence');
  await until(()=>cdp.eval(`DB.pickZone('hairpin')===${JSON.stringify(dialogue.replace('{name}','星澜🌟'))}`),'dialogue SSE to pet');
  await until(()=>panelCdp.eval('!!document.getElementById("persona-preview")&&!personaBusy'),'saved editor');
  await panelCdp.eval('document.getElementById("persona-preview").click();');await sleep(150);
  assert.equal(await cdp.eval('bubbleTextEl.textContent'),dialogue.replace('{name}','星澜🌟'));
  assert.equal(await cdp.eval('window.x===1'),false);
  // New server data while typing must not destroy or block saving the local draft.
  const draft='未保存的草稿 {name}';
  await panelCdp.eval(`document.getElementById('persona-lines').focus();document.getElementById('persona-lines').value=${JSON.stringify(draft)};document.getElementById('persona-lines').dispatchEvent(new Event('input',{bubbles:true}));`);
  await api('/api/dialogues','POST',{lang:'zh-CN',category:'actions.edgeDock',lines:['测试停靠 {name}']});await sleep(150);
  assert.equal(await panelCdp.eval('document.getElementById("persona-lines").value'),draft);
  await panelCdp.eval('document.getElementById("persona-save-lines").click();');
  await until(async()=>{const data=await api('/api/dialogues?data=1');return data.overrides?.['zh-CN']?.['zones.hairpin']?.[0]===draft;},'save after external SSE update');
  await until(()=>panelCdp.eval('!!document.getElementById("persona-reset-lines")&&!personaBusy'),'reset editor');
  await panelCdp.eval('document.getElementById("persona-reset-lines").click();');
  await until(async()=>{const data=await api('/api/dialogues?lang=zh-CN');return !data.categories.find(c=>c.id==='zones.hairpin').custom;},'category reset');
  const invalidName=await fetch(origin+'/api/pet-prefs',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({petName:' '})});assert.equal(invalidName.status,400);
  const foreign=await fetch(origin+'/api/dialogues',{headers:{Origin:'https://example.com'}});assert.equal(foreign.status,403);
  for(const lang of ['zh-CN','zh-TW','en','ja','ko'])assert.equal((await api('/api/dialogues?lang='+lang)).categories.length,103);
  await until(()=>panelCdp.eval('!!document.getElementById("persona-lines")'),'final persona editor');
  await panelCdp.call('Page.captureScreenshot',{format:'png'}).then(r=>fs.writeFileSync(path.join(cwd,'work','part5-persona.png'),Buffer.from(r.data,'base64')));
  assert.deepEqual(panelCdp.errors,[]);
  assert.deepEqual(cdp.errors,[]);
  console.log(JSON.stringify({result:'PASS',idleCanvasFps:Math.round(fps*10)/10,checks:['delayed single, double quota toggle and right menu','zero redraw at settled dock','one hover enter/leave and transparent margins','auto sleep and new pose','physical click wake','both sides stay quiet during work and hover','top/bottom chrome containment','4K wallpaper action appears only in settings and receives clicks','two quota rows with reset beside percentage and room around the sprite','Windows drag starts from native tracking without a browser move','settings controls','embedded sleep at the edge and manual drag out','name save and SSE','103 categories in five languages','dialogue save/reset/preview and SSE','unsaved draft preserved across SSE','plain-text XSS safety','API validation and local origin','no uncaught page errors'],chrome},null,2));
} finally {
  if(personaBackup){
    const {prefs,dialogues}=personaBackup;
    for(const category of ['zones.hairpin','actions.edgeDock']){
      const previous=dialogues.overrides?.['zh-CN']?.[category];
      if(previous)await api('/api/dialogues','POST',{lang:'zh-CN',category,lines:previous});
      else await api('/api/dialogues?lang=zh-CN&category='+encodeURIComponent(category),'DELETE');
    }
    await api('/api/pet-prefs','POST',{language:prefs.language,...(prefs.petName?{petName:prefs.petName}:{resetName:true})});
  }
  if(panelCdp)panelCdp.ws.close();
  if(cdp){try{await cdp.call('Browser.close');}catch{} cdp.ws.close();}
  if(child.exitCode===null)child.kill();
}
