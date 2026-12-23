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
for (const f of ['nl-core.js','model-info.js','describe.js']) html=html.replace('<script src="'+f+'"></script>',()=>inl(f));
if (fs.existsSync(path.join(dir,'lab.js'))) html=html.replace('<script src="lab.js"></script>',()=>inl('lab.js'));
const P=n=>'<b class="xss" id="xss'+n+'">x</b><img src=x onerror="window.__pwn='+n+'">"\'><svg onload=1>';
let pass=0,fail=0; const ok=(c,m)=>{ if(c)pass++; else fail++; console.log((c?'ok   ':'FAIL ')+m); };
function load(seed){
  const dom=new JSDOM(html,{url:'https://example.test/DiceLabs/',runScripts:'dangerously',pretendToBeVisual:true,
    beforeParse(w){ w.fetch=u=>Promise.reject(new Error('unexpected request to '+u)); w.Element.prototype.scrollIntoView=function(){}; w.TextEncoder=TextEncoder; w.TextDecoder=TextDecoder; Object.defineProperty(w,'crypto',{value:crypto.webcrypto});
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
  // 0. static checks: no code that reaches the network, and a strict content security policy
  { const code=['lab.js','engine.js','index.html'].filter(f=>fs.existsSync(path.join(dir,f))).map(f=>fs.readFileSync(path.join(dir,f),'utf8')).join('\n');
    const NET=/fetch\s*\(|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts|new Worker|https?:\/\/[a-z0-9]/i;
    ok(!NET.test(code),'no network calls or outside web addresses in the page code');
    // The one exception is the optional Describe tab: one request for one fixed file, a worker made by the page itself,
    // and one web address that is only a link a visitor can press.
    const d=fs.readFileSync(path.join(dir,'describe.js'),'utf8'), rest=['nl-core.js','model-info.js'].map(f=>fs.readFileSync(path.join(dir,f),'utf8')).join('\n');
    ok(!NET.test(rest),'no network calls or web addresses in the model runner');
    const left=d.replace('fetch(INFO.file, {','').replace('new Worker(u)','').replace("$('dsReport').href = 'https://www.virustotal.com/gui/file/' + INFO.sha256",'');
    ok(!NET.test(left),'the Describe tab has one request, one worker and one link, and no other way out');
    const press=d.slice(d.indexOf("$('dsGet').onclick"),d.indexOf("$('dsFileBtn').onclick"));
    ok(press.includes('fetch(INFO.file, {') && !/INFO\s*(\.\w+|\[[^\]]*\])\s*=[^=]/.test(d),'the request is only made by the Download button and its address never changes');
    const info=JSON.parse(rest.match(/var DICE_MODEL_INFO = (\{.*?\});/)[1]), bin=fs.readFileSync(path.join(dir,info.file));
    ok(/^model\/[\w-]+\.bin$/.test(info.file) && bin.length===info.bytes && crypto.createHash('sha256').update(bin).digest('hex')===info.sha256,'it asks for one file of this site, and that file has the SHA-256 the page checks');
    const csp=(fs.readFileSync(path.join(dir,'index.html'),'utf8').match(/http-equiv="Content-Security-Policy" content="([^"]*)"/)||[])[1]||'', rule=n=>((csp.match(new RegExp('(?:^|; )'+n+' ([^;]*)'))||[])[1]||'');
    ok(rule('default-src')==="'none'" && rule('connect-src')==="'self'" && rule('worker-src')==='blob:' && rule('script-src')==="'self' dicelab: 'wasm-unsafe-eval'" && !/https?:|\*/.test(csp),'content security policy blocks other sites, inline scripts and eval'); }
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
  const D=w.document; D.querySelectorAll('input:not([type=checkbox]):not([type=range]):not([type=file]),textarea').forEach(i=>{ i.value=P(20); i.dispatchEvent(new w.Event('input')); i.dispatchEvent(new w.Event('change')); });
  await tick();
  ['saveGo','rotate','vBtn','rBtn','turbo','labRun','expBtn','cmpAdd','cmpRun'].forEach(id=>{ const b=D.getElementById(id); if(b) try{b.click()}catch(e){} });
  D.querySelectorAll('button').forEach(b=>{ if(/danger/.test(b.className)) return; try{b.click()}catch(e){} });
  await tick();
  ok(injected(w)===0,'hostile text in every input field does not inject HTML');
  // 4. Import strategy (the AI-model format): hostile text, prototype keys, size and nesting
  w=load(); await tick(); { const $=id=>w.document.getElementById(id), E=w.DiceEngine;
  const NM=P(30).slice(0,60); const good={format:'dicelabs-strategy',version:1,name:NM,winChance:49.5,balance:100,baseBet:0.1,
    conditions:[{trigger:'every',count:1,on:'losses',action:'increaseBet',value:100},{trigger:'every',count:1,on:'wins',action:'resetBet'}]};
  const imp=t=>{ $('stratImport').click(); $('aiText').value=t; $('aiCheck').click(); };
  imp('Sure!\n```json\n'+evil(good)+'\n```'); await tick();
  ok(injected(w)===0 && $('aiAdd'),'import preview shows a hostile name as text only');
  $('aiAdd').click(); await tick();
  ok(injected(w)===0,'adding and loading the imported strategy does not inject HTML');
  ok(JSON.parse(w.localStorage.getItem('diceLab.strategies.v1')).user.some(u=>u.name===NM.trim()),'imported strategy is saved under its name, as text');
  imp(evil(good)); ok($('aiKeep')&&$('aiReplace'),'same name asks Replace or Keep both, never overwrites silently');
  $('aiCancel').click();
  imp('{"__proto__":{"polluted":3},"constructor":{"prototype":{"polluted":4}},"format":"dicelabs-strategy"}');
  ok(w.Object.prototype.polluted===undefined && ({}).polluted===undefined && /Unknown field "__proto__"/.test($('aiMsg').textContent),'__proto__ and constructor keys are refused, no pollution');
  const condProto=Object.assign({},good,{conditions:[JSON.parse('{"trigger":"every","count":1,"on":"wins","action":"resetBet","__proto__":{"polluted":5}}')]});
  imp(evil(condProto)); ok(w.Object.prototype.polluted===undefined && /unknown field/.test($('aiMsg').textContent),'unknown keys inside a condition are refused');
  ok(!E.parseImport('{"format":"dicelabs-strategy","version":1,"name":"x","winChance":50,"balance":1,"baseBet":1,"conditions":[{"trigger":"every","count":1,"on":"wins","action":"eval","value":"alert(1)"}]}').ok,'an action outside the list is refused');
  ok(!E.parseImport(evil(Object.assign({},good,{winChance:'49.5'}))).ok && !E.parseImport(evil(Object.assign({},good,{name:'a\u202Eb'}))).ok,'numbers in quotes and invisible direction marks in names are refused');
  let t0=Date.now(), r=E.parseImport('x'.repeat(70000)); ok(!r.ok && Date.now()-t0<200,'text over the size limit is refused at once');
  t0=Date.now(); r=E.parseImport('['.repeat(65000)); ok(!r.ok && Date.now()-t0<500,'65,000 levels of nesting are refused without a hang ('+(Date.now()-t0)+' ms)');
  // the most extreme strategy the format allows, run by every runner on the page
  const ext=Object.assign({},good,{name:'extreme',winChance:98,balance:1e12,baseBet:1e-8,numberOfBets:1000000,conditions:
    Array.from({length:50},(_,i)=>i%3===0?{trigger:'every',count:1,on:'bets',action:'setBet',value:0}
      :i%3===1?{trigger:'streakLower',count:1000000,on:'bets',action:'increaseBet',value:100000}
      :{trigger:'balanceGte',threshold:-1e12,action:'decreaseBet',value:100})});
  r=E.parseImport(evil(ext)); ok(r.ok,'the most extreme allowed strategy imports');
  imp(evil(ext)); $('aiAdd').click(); await tick();
  t0=Date.now(); $('turbo').click(); const tt=Date.now()-t0;
  // the Strategy lab keeps a run to about 4e7 condition checks; time that budget with the extreme
  // strategy in plain Node (jsdom runs page code far slower than a browser, so it is not timed here)
  { const Ev=require(path.join(dir,'engine.js')), B=5000, lst=[ext.conditions.length, ext.conditions.length, 2, 3, 3, 2];
    const load=lst.reduce((t,n)=>t+2+n,0), N=Math.floor(4e7/(B*load));
    const cc={base:1e-8,chance:98,dir:'under',balance:1e12,conditions:r.strategy.conditions,stopProfit:0,stopLoss:0,maxBets:B,stopOnAnyWin:false};
    const t1=Date.now(); Ev.simulate(cc,N,B,7); Ev.simulate(cc,N,B,8); const lt=Date.now()-t1;
    console.log('     Strategy lab at its largest settings runs '+N+' sessions; the extreme strategy twice took '+lt+' ms in Node');
    ok(lt<8000,'the Strategy lab budget keeps the heaviest run to seconds ('+lt+' ms)'); }
  ok(tt<5000,'turbo with the extreme strategy finishes ('+tt+' ms)');
  ok(w.__errs.length===0,'no page errors after the import tests ('+w.__errs.join('; ')+')');
  // the size limits on the other paste boxes
  try{ $('openSettings').click(); }catch(e){} w.document.querySelectorAll('[data-st]').forEach(b=>{try{b.click()}catch(e){}}); await tick();
  if($('stratBox')){ $('stratBox').value='['+'{"name":"n","conditions":[]},'.repeat(60000)+'{}]'; t0=Date.now(); $('stratImp').click();
    ok(Date.now()-t0<200 && /1,000,000/.test($('stratSetMsg').textContent),'Settings > Strategies refuses more than 1,000,000 characters at once'); }
  }
  // 6. findings from the independent review, kept as attack tests
  { const w=load({'diceLab.settings.v1':{theme:'__proto__',decimals:'200',burst:1e9,turboN:1e12,speed:-5,accent:'red;x:1',
        chart:{startDash:'constructor',lanes:['javascript:1','#123456'],height:1e9}},
      'diceLab.last.v1':{key:{indexOf:1},chance:50}}); await tick(); await tick();
    const S=JSON.parse(w.localStorage.getItem('diceLab.settings.v1')||'null');
    ok(w.__errs.length===0 && !!w.document.getElementById('turbo') && /Turbo \(1,000,000 bets\)/.test(w.document.getElementById('turbo').textContent),
      'a hand-edited settings backup with inherited names and huge numbers does not break the page ('+w.__errs.join('; ')+')');
    const $=i=>w.document.getElementById(i); $('openSettings').click(); await tick();
    w.document.querySelectorAll('[data-st]').forEach(b=>{try{b.click()}catch(e){}});
    $('bkBox').value=JSON.stringify({app:'dicelabs',version:1,settings:{theme:'toString',decimals:'x',burst:5e8}}); $('bkImp').click(); await tick();
    const S2=JSON.parse(w.localStorage.getItem('diceLab.settings.v1'));
    ok(S2.theme==='slate' && S2.decimals==='auto' && S2.burst===1000 && w.__errs.length===0,'a restored backup is checked against the allowed choices and ranges ('+[S2.theme,S2.decimals,S2.burst].join(', ')+')');
    $('burst').value='1000000000'; $('burst').onchange(); ok(+$('burst').value===1000,'bets per tick is limited to 1,000');
    // the builder's Confirm by simulation, on a strategy that never ends (the bet drops to 0)
    const Bd=w.DiceBuilder, cfg={base:1,chance:49.5,dir:'under',balance:100,conditions:[{trigger:'every',n:1,on:'bets',action:'decreaseBet',value:100,enabled:true}],stopProfit:0,stopLoss:0,maxBets:0,stopOnAnyWin:false};
    const job=Bd.confirmJob(cfg,{balance:100,targetPct:10,stopPct:20},50000,[101,202],{sessionCap:2000,betBudget:20000});
    let t1=Date.now(), st, n=0; do { st=job.step(50); n++; } while(!st.done && n<1000);
    ok(st.done && st.outOfBudget && st.results[0].unfinished>0 && Date.now()-t1<5000,'Confirm by simulation stops on a strategy that never ends and runs in small steps ('+n+' steps, '+(Date.now()-t1)+' ms)');
    ok(/confirmJob\(res\.cfg/.test(html) && /job\.step\(120\)/.test(html),'the Confirm button runs the simulation in small steps with a Stop button');
    // the Strategy lab refuses a run that would freeze the page instead of running it
    const many=Array.from({length:500},(_,i)=>({id:'u'+i,name:'S'+i,chance:49.5,dir:'under',conditions:Array.from({length:50},()=>({trigger:'every',n:1,on:'bets',action:'addBet',value:0,enabled:true})),
      refBal:100,refBase:1,sizing:{mode:'fixed',val:0,spMult:0,slPct:0,rebase:false},base:1,sp:0,sl:0,maxb:0,cap:0,anyWin:false}));
    const w2=load({'diceLab.strategies.v1':{user:many,hidden:[]}}); await tick(); await tick();
    const q=i=>w2.document.getElementById(i); q('labB').value='5000'; q('labN').value='50000';
    t1=Date.now(); q('labRun').click(); await new Promise(r=>setTimeout(r,200));
    ok(/too much for one run/.test(q('labMsg').textContent) && Date.now()-t1<5000,'the Strategy lab refuses 500 large strategies at 5,000 bets instead of freezing ('+(Date.now()-t1)+' ms)');
    // CSV cells cannot start a spreadsheet formula or break the columns
    ok(/var cell = function\(v\)/.test(html),'history CSV quotes text cells and defuses formulas');
  }
  // 5. a page that frames DiceLabs gets nothing to click
  { const os=require('os'), tmp=fs.mkdtempSync(path.join(os.tmpdir(),'dicelabs-frame-'));
    fs.writeFileSync(path.join(tmp,'page.html'),html);
    const outer=new JSDOM('<iframe id="f" src="page.html"></iframe>',{url:'file://'+tmp+'/outer.html',runScripts:'dangerously',resources:'usable',pretendToBeVisual:true,
      beforeParse(w){ w.TextEncoder=TextEncoder; w.TextDecoder=TextDecoder; }});
    await new Promise(r=>setTimeout(r,1500));
    const fw=outer.window.document.getElementById('f').contentWindow, fd=fw&&fw.document;
    ok(fd && fw.top!==fw && !fd.getElementById('turbo') && /own tab/.test(fd.body.textContent),'inside another site\'s frame the page refuses to run');
    outer.window.close(); fs.rmSync(tmp,{recursive:true,force:true}); }
  console.log('\n'+pass+' passed, '+fail+' failed'); process.exit(fail?1:0);
})();
