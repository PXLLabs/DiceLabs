#!/usr/bin/env node
// Attack harness: loads a DiceLabs page build (index.html + lab.js + engine.js) in jsdom and pushes
// hostile text through every place outside text reaches the page. Usage: NODE_PATH=<folder with jsdom>/node_modules node tests/security_test.js docs
'use strict';
const fs=require('fs'),path=require('path'),crypto=require('crypto');
const { JSDOM } = require(process.argv[3] || 'jsdom');
const dir=path.resolve(process.argv[2]);
let html=fs.readFileSync(path.join(dir,'index.html'),'utf8');
const inl=f=>'<script>'+fs.readFileSync(path.join(dir,f),'utf8').replace(/<\/script/gi,'<\\/script')+'</script>';
html=html.replace(/<meta http-equiv="Content-Security-Policy"[^>]*>/,'')
  .replace('<script src="engine.js"></script>',()=>inl('engine.js'));
if (fs.existsSync(path.join(dir,'lab.js'))) html=html.replace('<script src="lab.js"></script>',()=>inl('lab.js'));
const P=n=>'<b class="xss" id="xss'+n+'">x</b><img src=x onerror="window.__pwn='+n+'">"\'><svg onload=1>';
let pass=0,fail=0; const ok=(c,m)=>{ if(c)pass++; else fail++; console.log((c?'ok   ':'FAIL ')+m); };
function load(seed){
  const dom=new JSDOM(html,{url:'https://example.test/DiceLabs/',runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w){ w.TextEncoder=TextEncoder; w.TextDecoder=TextDecoder; Object.defineProperty(w,'crypto',{value:crypto.webcrypto});
      w.alert=()=>{w.__pwn='alert'}; w.navigator.clipboard={writeText:()=>Promise.resolve()};
      if(seed) for(const k in seed) w.localStorage.setItem(k, typeof seed[k]==='string'?seed[k]:JSON.stringify(seed[k])); }});
  const w=dom.window; w.__errs=[]; w.addEventListener('error',e=>w.__errs.push(e.message)); return w;
}
function injected(w){ // any element our payload made, or any inline event handler attribute
  const d=w.document; let bad=d.querySelectorAll('.xss, img[src="x"], svg[onload]').length;
  d.querySelectorAll('*').forEach(e=>{ for(const a of e.attributes) if(/^on/i.test(a.name)) bad++; });
  return bad + (w.__pwn?1:0);
}
const evil=JSON.stringify;
const tick=()=>new Promise(r=>setTimeout(r,30));
(async()=>{
  // 1. hostile saved strategies and settings already in storage
  const strat={ id:P(1).slice(0,30), name:P(2), chance:'49.5"><b class=xss>', dir:'under"><b class=xss>',
    conditions:[{trigger:'every',n:'1"><b class=xss>',on:'losses',action:'increaseBet',value:'100<b class=xss>'}] };
  let w=load({'diceLab.strategies.v1':{user:[strat],hidden:[P(3)]},
    'diceLab.settings.v1':{__proto__:{polluted:1},theme:P(4),chart:{lanes:[P(5),'user:'+P(6)]}},
    'diceLab.last.v1':{bal:P(7),cs:P(8),conds:[{trigger:P(9),action:P(10)}]}});
  await tick();
  ok(injected(w)===0,'hostile strategy, settings and last-setup storage do not inject HTML');
  ok(({}).polluted===undefined && w.Object.prototype.polluted===undefined,'no prototype pollution from stored settings');
  ok(w.__errs.length===0,'page still loads with hostile storage ('+w.__errs.join('; ')+')');
  // open every settings tab and the strategy list
  try{ w.document.getElementById('openSettings').click(); }catch(e){}
  w.document.querySelectorAll('[data-tab],[data-st]').forEach(b=>{try{b.click()}catch(e){}});
  await tick(); ok(injected(w)===0,'settings panels with hostile stored data do not inject HTML');
  // 2. import box and backup box
  w=load(); await tick(); const $=id=>w.document.getElementById(id);
  try{ $('openSettings').click(); }catch(e){}
  w.document.querySelectorAll('[data-tab],[data-st]').forEach(b=>{try{b.click()}catch(e){}});
  await tick();
  if($('stratBox')){ $('stratBox').value=evil([strat,{name:P(11),conditions:[]},{__proto__:{polluted:2},name:'p',conditions:[]}]); $('stratImp').click(); await tick();
    ok(injected(w)===0,'Settings > Strategies import box does not inject HTML');
    ok(w.Object.prototype.polluted===undefined,'no prototype pollution from the import box');
    const big=JSON.stringify(Array.from({length:20000},(_,i)=>({name:'n'+i,conditions:Array.from({length:50},()=>({trigger:'every',n:1,on:'bets',action:'addBet',value:1}))})));
    $('stratBox').value=big; const t0=Date.now(); try{$('stratImp').click();}catch(e){} console.log('     huge import ('+(big.length/1e6).toFixed(1)+' MB) took '+(Date.now()-t0)+' ms; strategies now '+(w.document.getElementById('preset').options.length));
  }
  if($('bkBox')){ $('bkBox').value=evil({settings:{theme:P(12)},strategies:{user:[strat]},last:{cs:P(13)}}); try{$('bkImp').click(); $('bkImp').click();}catch(e){} await tick();
    ok(injected(w)===0,'Settings > Backup load does not inject HTML'); }
  // 3. every text input gets the payload, then the page acts on it
  w=load(); await tick();
  const D=w.document; D.querySelectorAll('input:not([type=checkbox]):not([type=range]),textarea').forEach(i=>{ i.value=P(20); i.dispatchEvent(new w.Event('input')); i.dispatchEvent(new w.Event('change')); });
  await tick();
  ['saveGo','rotate','vBtn','rBtn','turbo','labRun','expBtn','cmpAdd','cmpRun'].forEach(id=>{ const b=D.getElementById(id); if(b) try{b.click()}catch(e){} });
  D.querySelectorAll('button').forEach(b=>{ if(/danger/.test(b.className)) return; try{b.click()}catch(e){} });
  await tick();
  ok(injected(w)===0,'hostile text in every input field does not inject HTML');
  console.log('\n'+pass+' passed, '+fail+' failed'); process.exit(fail?1:0);
})();
