// ===== CONTROLS: do the obvious thing, ask only when there is a real choice =====
// Walking into something performs its natural action (chop, mine, gather, drink, open). Friendly people step aside.
// A context action (chip on the map, E key, the pad's centre button) always shows and performs the best thing to do here.
// Tapping something far away walks there and then uses it. Desktop gets hover labels and number keys on menu options.

const NOT_ACTION=/^(Close|Leave|Back|Walk here|Look|Examine|Set it on fire)$/;
// natural actions, best first; each entry: [label pattern, extra test on the tile]
const BUMP_DEFAULTS=[
 [/^Open door$/,()=>true],
 [/^Chop down$/,()=>hasItem('axe')],
 [/^Gather$/,()=>true],
 [/^Mine$/,(x,y)=>!tdef(x,y).wall&&hasItem('pick')],
 [/^Drink$/,()=>G.p.thirst<92],
 [/^Fill flasks$/,()=>true],
 [/^Fish/,()=>true],
];
const HERE_DEFAULTS=/^(Pick up|Enter |Go down|Go up|Climb down|Climb up|Descend|Ascend|Take the stairs|Board |Read |Search the|Soak in|Rest in the shade|Take the deep passage)/;

function actionable(sh){return(sh&&sh.options||[]).filter(o=>o&&!NOT_ACTION.test(o.label||''))}
function bumpDefault(x,y,sh){const opts=actionable(sh).filter(o=>!o.disabled);for(const[re,ok]of BUMP_DEFAULTS){const o=opts.find(q=>re.test(q.label));if(o&&ok(x,y))return o}return null}
function shootable(c){const p=G.p;if(!c||isP(c)||c.ally||c.tame||c.charm>0)return false;if(hostile(c,p))return true;const T=SP[c.s].tags;return !!(T.animal&&!T.person)}
function friendlyTalker(c){return c&&!isP(c)&&SP[c.s]&&SP[c.s].tags.talks&&!hostile(c,G.p)&&!c.ko&&!(c.sleep>0)}
function tileWord(x,y){const its=L.items[IX(x,y)];const d=tdef(x,y);return cap((d.n||'something').toLowerCase())}

// ---- walking into things
const _ctMove=actMove;actMove=function(dx,dy){const p=G.p;if(!G||G.over)return _ctMove(dx,dy);const nx=p.x+dx,ny=p.y+dy;const e=at(nx,ny);
 // friendly people: step past them instead of opening a conversation
 if(e&&friendlyTalker(e)&&!e.ally&&!p.aboard){RT.bumpTalk=1;const ox=p.x,oy=p.y;const r=_ctMove(dx,dy);RT.bumpTalk=0;if(r&&r.sheet&&p.x===ox&&p.y===oy){msg(cname(e)+' is in your way. Tap them, or press T, to talk.','hint');return null}return r}
 const r=_ctMove(dx,dy);
 if(r&&r.tile){const{x,y}=r.tile;const sh=actionSheetFor(x,y);const o=bumpDefault(x,y,sh);if(o)return o.fn();if(!actionable(sh).length||tdef(x,y).wall){if(!RT.bumpNote||RT.bumpNote!==IX(x,y)){RT.bumpNote=IX(x,y);msg(tileWord(x,y)+(actionable(sh).length?'. Long-press or right-click it to '+actionable(sh).map(o=>o.label.toLowerCase()).slice(0,2).join(' or ')+'.':'.'),'hint')}return null}return{sheet:sh}}
 return r};

// ---- what to do right here: one best action, for the chip, the E key and the pad's centre button
function contextAction(){const p=G.p;if(!G||G.over||!L)return null;const key=G.turn+':'+p.x+':'+p.y+':'+L.id+':'+p.inv.length+':'+(L.items[IX(p.x,p.y)]||[]).length;if(RT.ctxKey===key)return RT.ctx;RT.ctxKey=key;RT.ctx=null;try{
 // 1. something on your own tile: items, stairs, entrances
 const own=actionSheetFor(p.x,p.y);const ho=actionable(own).find(o=>!o.disabled&&HERE_DEFAULTS.test(o.label));if(ho)return RT.ctx={label:ho.label,run:()=>ho.fn()};
 // 2. someone to talk to, the one you face first
 const order=[p.face||0].concat([0,1,2,3,4,5,6,7].filter(i=>i!==(p.face||0)));for(const i of order){const[dx,dy]=DIRS[i];const c=at(p.x+dx,p.y+dy);if(friendlyTalker(c)&&RT.vis.has(IX(c.x,c.y)))return RT.ctx={label:'Talk to '+cname(c),run:()=>talkSheet(c),talk:c}}
 // 3. a natural action on a neighbouring tile
 for(const i of order){const[dx,dy]=DIRS[i];const x=p.x+dx,y=p.y+dy;if(!inb(L,x,y)||at(x,y))continue;const d=tdef(x,y);if(d.p&&!d.door&&!d.forage&&!d.waterSrc)continue;const sh=actionSheetFor(x,y);const o=bumpDefault(x,y,sh);if(o)return RT.ctx={label:o.label+(/^(Drink|Fill flasks|Gather|Mine|Fish)/.test(o.label)?'':' '),run:()=>o.fn(),tileName:d.n,x,y,lab:o.label}}
 }catch(e){console.error(e)}return null}
function ctxLabel(c){if(!c)return'';if(c.tileName&&c.lab)return c.lab.replace(/^Chop down$/,'Chop the '+c.tileName.toLowerCase()).replace(/^Gather$/,'Gather '+c.tileName.toLowerCase()).replace(/^Mine$/,'Mine the '+c.tileName.toLowerCase()).replace(/^Open door$/,'Open the door').replace(/^Drink$/,'Drink from the '+c.tileName.toLowerCase());return c.label}
function doContext(){if(!G||G.over||!$('#sheet').hidden)return;const c=contextAction();if(!c){showSheet(actionSheetFor(G.p.x,G.p.y));return}RT.ctxKey=null;handle(c.run());refresh()}
function talkNearest(){const p=G.p;const order=[p.face||0].concat([0,1,2,3,4,5,6,7].filter(i=>i!==(p.face||0)));for(const i of order){const[dx,dy]=DIRS[i];const c=at(p.x+dx,p.y+dy);if(friendlyTalker(c)){handle(talkSheet(c));return}}msg('There is nobody next to you to talk to.','hint');refresh()}
function pickUpHere(){const p=G.p;const sh=actionSheetFor(p.x,p.y);const o=actionable(sh).find(q=>/^Pick up/.test(q.label)&&!q.disabled);if(o){handle(o.fn());refresh()}else{msg('Nothing here to pick up.','hint');refresh()}}

// ---- the chip on the map
function ensureChip(){let c=$('#ctxact');if(c)return c;c=el('button','ctxact','');c.id='ctxact';c.onclick=e=>{e.stopPropagation();doContext()};const mb=$('#mapbox');if(mb)mb.appendChild(c);return c}
const _ctRefresh=refresh;refresh=function(){_ctRefresh();try{if(!G||!G.p||$('#game').hidden)return;const chip=ensureChip();const busy=G.over||!$('#sheet').hidden||UI.walking||UI.target||UI.build;const a=busy?null:contextAction();if(a){chip.innerHTML='<span>'+esc(ctxLabel(a))+'</span><kbd>E</kbd>';chip.hidden=false}else chip.hidden=true;const h=$('#here');if(h){h.textContent=a?'GO':'HERE';h.title=a?ctxLabel(a)+' (E)':'Everything you can do here (Space)';h.classList.toggle('hot',!!a)}}catch(e){console.error(e)}};

// ---- walk somewhere, then do something there
function adjacentSpot(x,y){const p=G.p;let best=null,bd=1e9;for(const[dx,dy]of DIRS){const ax=x+dx,ay=y+dy;if(!inb(L,ax,ay)||!seenAt(ax,ay))continue;if(ax===p.x&&ay===p.y)return{x:ax,y:ay};const d=tdef(ax,ay);if(!d.p||d.swim||at(ax,ay)||d.trap||L.fire[IX(ax,ay)])continue;const dd=dist(ax,ay,p.x,p.y);if(dd<bd){bd=dd;best={x:ax,y:ay}}}return best}
function walkThen(x,y,fn,who){const p=G.p;if(dist(p.x,p.y,x,y)<=1){handle(fn());return}const a=adjacentSpot(x,y);if(!a){showSheet(actionSheetFor(x,y));return}UI.walkAfter={x:a.x,y:a.y,fn,who,tx:x,ty:y,tries:(UI.walkAfter&&UI.walkAfter.who===who&&who?UI.walkAfter.tries:0)};startWalk(a.x,a.y);if(!UI.walking&&!(p.x===a.x&&p.y===a.y))UI.walkAfter=null}
const _ctStepWalk=stepWalk;stepWalk=function(){const w0=UI.walkAfter;
 // a person you are walking up to: stop as soon as you are beside them, wherever they have wandered
 if(w0&&w0.who&&UI.walking&&G&&!G.over){const c=w0.who;if(c.dead||!L.cr.includes(c)){UI.walkAfter=null}else if(dist(c.x,c.y,G.p.x,G.p.y)<=1){UI.walking=null;UI.walkAfter=null;refresh();handle(w0.fn());return}}
 _ctStepWalk();try{const w=UI.walkAfter;if(w&&!UI.walking){UI.walkAfter=null;const p=G.p;if(G.over||!$('#sheet').hidden)return;if(w.who){const c=w.who;if(c.dead||!L.cr.includes(c))return;if(dist(c.x,c.y,p.x,p.y)<=1){handle(w.fn());return}if(w.tries<6&&dist(c.x,c.y,p.x,p.y)<=30&&RT.vis.has(IX(c.x,c.y))){UI.walkAfter=Object.assign({},w,{tries:w.tries+1});walkThen(c.x,c.y,w.fn,c);return}msg(cname(c)+' has moved off.','hint');refresh();return}if(p.x===w.x&&p.y===w.y)handle(w.fn())}}catch(e){console.error(e)}};
const _ctPointer=onTap;onTap=function(t){try{if(G&&!G.over&&inb(L,t.x,t.y)&&!UI.target&&!UI.build){const p=G.p;const e=at(t.x,t.y);
  // an enemy in sight with a bow or gun ready: tap = shoot (or reload)
  if(e&&shootable(e)&&RT.vis.has(IX(t.x,t.y))&&dist(e.x,e.y,p.x,p.y)>1){const o=actionable(actionSheetFor(t.x,t.y)).find(q=>/^(Shoot|Reload)/.test(q.label)&&!q.disabled);if(o){handle(o.fn());refresh();return}}
  // people you can talk to: tap = talk (walking over first if needed)
  if(e&&friendlyTalker(e)&&RT.vis.has(IX(t.x,t.y))&&!(e.x===p.x&&e.y===p.y)){walkThen(t.x,t.y,()=>talkSheet(e),e);return}
  // trees, plants, wells, doors and the like: tap = walk over and use
  if(!e&&seenAt(t.x,t.y)&&!(t.x===p.x&&t.y===p.y)&&!p.aboard){const d=tdef(t.x,t.y);const can=d.door||d.forage||d.waterSrc&&!d.swim&&!d.ocean&&p.thirst<92||d.chop&&hasItem('axe')||d.mine&&!d.wall&&hasItem('pick');if(!plainWalkable(t.x,t.y)&&can){if(dist(p.x,p.y,t.x,t.y)<=40){walkThen(t.x,t.y,()=>{const s2=actionSheetFor(t.x,t.y);const o2=bumpDefault(t.x,t.y,s2);return o2?o2.fn():{sheet:s2}});return}}}
 }}catch(err){console.error(err)}return _ctPointer(t)};

// ---- desktop: a label under the cursor naming what is there and what a click does
function tipFor(x,y){const p=G.p;if(!inb(L,x,y)||!seenAt(x,y))return null;const vis=RT.vis.has(IX(x,y));const e=vis&&at(x,y);if(e&&isP(e))return{name:p.name+' (you)',act:'Click: everything you can do here'};if(e){const host=hostile(e,p);let shoot=null;if(shootable(e)&&dist(e.x,e.y,p.x,p.y)>1){const o=actionable(actionSheetFor(x,y)).find(q=>/^(Shoot|Reload)/.test(q.label)&&!q.disabled);if(o)shoot='Click: '+o.label.replace(/^Shoot.*/,'shoot').toLowerCase()+(o.sub?' ('+o.sub+')':'')}return{name:cname(e)+(host?' · hostile':''),act:shoot||(host?(dist(e.x,e.y,p.x,p.y)<=1?'Click: attack':'Right-click: options'):friendlyTalker(e)?'Click: talk':'Click: options')}}const its=vis&&L.items[IX(x,y)];const d=tdef(x,y);let name=d.n||'';if(its&&its.length)name=its.slice(0,2).map(iname).join(', ')+(its.length>2?' and more':'')+' · '+name;let act='';if(plainWalkable(x,y))act='Click: walk here';else if(d.chop)act=hasItem('axe')?'Click: chop':'Needs an axe to chop';else if(d.forage)act='Click: gather';else if(d.waterSrc)act='Click: drink';else if(d.door)act='Click: open';else if(d.mine&&!d.wall)act=hasItem('pick')?'Click: mine':'Needs a pick to mine';return{name:cap(name),act}}
function bindTip(){const cv=$('#map');if(!cv||cv.dataset.tip)return;cv.dataset.tip=1;if(!matchMedia('(hover:hover) and (pointer:fine)').matches)return;const tip=el('div','maptip','');tip.id='maptip';tip.hidden=true;$('#mapbox').appendChild(tip);let last='';cv.addEventListener('pointermove',e=>{if(!G||!G.p||G.over){tip.hidden=true;return}const t=tileFromEvent(e);const k=t.x+','+t.y+':'+G.turn;const r=cv.getBoundingClientRect();tip.style.left=(e.clientX-r.left+14)+'px';tip.style.top=(e.clientY-r.top+14)+'px';if(k===last)return;last=k;const f=tipFor(t.x,t.y);if(!f||!f.name){tip.hidden=true;return}tip.innerHTML='<b>'+esc(f.name)+'</b>'+(f.act?'<small>'+esc(f.act)+'</small>':'');tip.hidden=false});cv.addEventListener('pointerleave',()=>{tip.hidden=true;last=''})}

// ---- menus: number keys shown on options, click outside to close
const _ctShowSheet=showSheet;showSheet=function(s){_ctShowSheet(s);try{const sh=$('#sheet');let n=0;[...sh.querySelectorAll('.opt:not([disabled])')].filter(b=>b.offsetParent!==null&&!b.querySelector('kbd')).forEach(b=>{n++;if(n<=9)b.insertAdjacentHTML('beforeend','<kbd class="okey">'+n+'</kbd>')});if(!sh.dataset.bd){sh.dataset.bd=1;sh.addEventListener('click',e=>{if(e.target===sh){closeSheet();refresh()}})}}catch(e){}};

// ---- keys: E or Enter = do it, T = talk, G or comma = pick up
document.addEventListener('keydown',e=>{if(!G||G.over||$('#game').hidden)return;if(e.target&&/INPUT|SELECT|TEXTAREA/.test(e.target.tagName))return;if(!$('#sheet').hidden||e.ctrlKey||e.metaKey||e.altKey)return;const k=e.key;if(k==='e'||k==='Enter'){e.preventDefault();doContext()}else if(k==='t'){e.preventDefault();talkNearest()}else if(k==='g'||k===','){e.preventDefault();pickUpHere()}},true);

const _ctBind=bindControls;bindControls=function(){_ctBind();try{const h=$('#here');if(h)h.onclick=()=>{if(G&&!G.over)doContext()};let lt=null;if(h){h.addEventListener('pointerdown',()=>{lt=setTimeout(()=>{lt='long';showSheet(actionSheetFor(G.p.x,G.p.y))},450)});h.addEventListener('pointerup',()=>{if(lt!=='long')clearTimeout(lt)})}bindTip()}catch(e){console.error(e)}};
const _ctSize=sizeMap;sizeMap=function(){_ctSize();try{bindTip()}catch(e){}};

// ---- help reflects the new controls
const _ctHelp=helpScreen;helpScreen=function(){_ctHelp();try{const b=$('#sheet .char');if(!b)return;const first=b.querySelector('h4+p');if(first)first.textContent='Tap or click where you want to go and you walk there. Tap a person to talk, a tree to chop it, a well to drink, a door to open it: if it is far away, you walk over first. Walking into things does the same. The gold button on the map always shows the best thing to do right where you stand. Long-press or right-click anything to see every option.';const k=el('div','',`<h4>Keyboard</h4><p class="small">Move: arrows, numpad or hjklyubn. <b>E</b> or <b>Enter</b>: do the action on the gold button. <b>T</b>: talk to whoever is next to you. <b>G</b>: pick up. <b>Space</b>: everything you can do here. <b>.</b>: wait. <b>S</b>: sneak. <b>F</b>: fish. <b>I</b> pack, <b>M</b> magic, <b>C</b> craft, <b>B</b> build, <b>Shift+M</b> map, <b>J</b> journal, <b>?</b> help. In menus, number keys pick an option and Esc closes.</p>`);b.insertBefore(k,b.children[2]||null)}catch(e){}};
