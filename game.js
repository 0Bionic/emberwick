'use strict';
/* Emberwick game: rules, combat, input. Floors come from dungeon.js, drawing from render.js, models from models.js.
   Map positions are (x, y) in tiles; in 3D that is (x, height, z=y), with south towards the viewer. */
{
const $=i=>document.getElementById(i),{sin,cos,floor,abs,min,max,sqrt,hypot,random}=Math;
const calm=matchMedia('(prefers-reduced-motion:reduce)').matches;let touch=matchMedia('(pointer:coarse)').matches;R.touch=touch;document.body.classList.toggle('touch',touch);

const WALL='#tHdMGUV',BOSSES='KWX',NPCS='EBhp';let M=HUB,mapId='f0',W,H,grid,ents=[],mobs=[],bolts=[],bits=[],floats=[],items=[],lights=[],flames=[],fires=[],dying=[],solid,time=0,tod=.69;
let S=null,mode='title',shake=0,world=null,hero=null,opt={size:1,sound:true,shadows:!touch,view:1,look:1};
const store={get(k){try{return JSON.parse(localStorage.getItem(k))}catch{return null}},set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}},del(k){try{localStorage.removeItem(k)}catch{}}};
{const o=store.get('emberwick-opt2')||{};Object.assign(opt,{sound:o.sound??true,shadows:o.shadows??!touch,size:o.size??1,view:o.view??1,look:o.look??1})}
/* what outlives a run: cinders, what they bought, and records */
const meta=Object.assign({cinders:0,hp:0,dmg:0,pot:0,gold:0,re:0,wpn:0,runs:0,wins:0,best:0},store.get('emberwick-meta')),keepMeta=()=>store.set('emberwick-meta',meta);
const pl={x:12,y:14,a:PI/2,vis:PI/2,walk:0,mv:0,swing:-1,combo:0,comboT:0,struck:0,cast:0,roll:-1,rollCd:0,ra:0,hurt:0,inv:0};
const at=(x,y)=>x<0||y<0||x>=W||y>=H?'#':grid[floor(y)*W+floor(x)],isWall=c=>WALL.includes(c);
const C={slime:[80,240,110],white:[255,250,235],bone:[235,220,180],ghost:[120,205,255],fire:[255,140,40],red:[235,50,40],gold:[255,200,60],smoke:[70,70,80],hex:[190,100,255],ice:[170,230,255]};
/* hp health, d damage, sp speed, re reach, wu wind-up, cd rest between blows */
const FOE={
s:{n:'Slime',hp:16,d:4,sp:1.4,re:.95,wu:.6,cd:1.1,xp:9,g:4,sz:.3,c:C.slime},
b:{n:'Bat',hp:10,d:4,sp:3.1,re:.85,wu:.34,cd:1.3,xp:8,g:2,sz:.28,c:C.red},
w:{n:'Wolf',hp:20,d:6,sp:2.8,re:1.15,wu:.42,cd:1.3,xp:13,g:5,sz:.3,c:C.red},
g:{n:'Goblin',hp:27,d:7,sp:2.1,re:1.1,wu:.5,cd:1.1,xp:16,g:8,sz:.25,c:C.red},
a:{n:'Goblin slinger',hp:18,d:6,sp:1.8,re:5.6,wu:.75,cd:1.7,xp:15,g:8,sz:.25,ranged:1,stop:4.2,c:C.red},
e:{n:'Ember slime',hp:22,d:13,sp:1.9,re:1.45,wu:.85,cd:1,xp:14,g:6,sz:.3,c:C.fire},
k:{n:'Skeleton',hp:34,d:8,sp:1.8,re:1.2,wu:.55,cd:1.1,xp:20,g:9,sz:.25,c:C.bone},
v:{n:'Crypt guard',hp:40,d:9,sp:1.4,re:1.2,wu:.65,cd:1.2,xp:26,g:12,sz:.28,c:C.bone},
z:{n:'Wraith',hp:28,d:8,sp:1.5,re:6,wu:.8,cd:1.6,xp:24,g:11,sz:.28,ranged:1,stop:3.4,c:C.ghost},
n:{n:'Bone caller',hp:42,d:9,sp:1.3,re:6,wu:.9,cd:2.2,xp:34,g:16,sz:.28,ranged:1,stop:4.6,c:C.hex},
K:{n:'Grub the goblin chief',hp:205,d:11,sp:1.9,re:1.4,wu:.7,cd:.9,xp:70,g:50,sz:.38,c:C.red},
W:{n:'The bone warden',hp:570,d:17,sp:1.65,re:1.6,wu:.72,cd:.9,xp:130,g:80,sz:.4,c:C.bone},
X:{n:'The Hollow King',hp:1500,d:27,sp:1.75,re:1.95,wu:.75,cd:.85,xp:200,g:120,sz:.5,c:C.fire}};
/* a few foes on each floor are marked by one of these */
const ELITE={swift:{n:'Swift',c:[.05,.35,.5],f:f=>{f.sp*=1.35;f.cd*=.7;f.wu*=.85}},giant:{n:'Giant',c:[.3,.2,.05],f:f=>{f.hp*=1.4;f.d*=1.25;f.re+=.2;f.z=1.4}},burning:{n:'Burning',c:[.7,.18,.02],f:()=>{}},vampiric:{n:'Vampiric',c:[.5,0,.2],f:()=>{}}};
const SOLID={T:.3,Y:.28,L:.14,l:.2,F:.58,o:.26,r:.26,S:.15,P:.9,c:.32,C:.32,A:.36,R:.36,E:.3,B:.32,h:.3,p:.32,u:.2};
const los=(x,y,a,b)=>{const d=hypot(a-x,b-y),n=Math.ceil(d*5);for(let i=1;i<n;i++){const c=at(x+(a-x)*i/n,y+(b-y)*i/n);if(c!=='V'&&isWall(c))return false}return true};

/* ---------- building the 3D world from a map ---------- */
let MAT,batch,wet;const o3=new THREE.Object3D(),col=new THREE.Color();
const gh=(x,y)=>M.ceil?0:wet(x,y)*-.34+(vnoise(x*.7,y*.7)-.5)*.12;
function put(k,x,h,z,o={}){const m=o.m||'cut',key=[k,m,floor(x/8),floor(z/8)].join();(batch[key]||(batch[key]={k,m,l:[]})).l.push([x,h,z,o.ry||0,o.s||1,o.c??1,o.sy||o.s||1])}
function flush(){for(const b of Object.values(batch)){const im=new THREE.InstancedMesh(prop(b.k),MAT[b.m],b.l.length);b.l.forEach(([x,h,z,ry,s,c,sy],i)=>{o3.position.set(x,h,z);o3.rotation.set(0,ry,0);o3.scale.set(s,sy,s);o3.updateMatrix();im.setMatrixAt(i,o3.matrix);typeof c==='number'?col.setScalar(c):col.setRGB(...c);im.setColorAt(i,col)});im.castShadow=!/^(slab|rug|fl|tuft|dn)/.test(b.k);im.receiveShadow=true;im.computeBoundingSphere();world.add(im)}}
const single=(k,x,h,z,m='plain')=>{const o=mesh(prop(k),MAT[m]);o.position.set(x,h,z);world.add(o);return o};
const flame=(x,h,z,s)=>{const o=single('flame',x,h,z);o.castShadow=false;flames.push({o,s,x,h,z})};
function ground(){const N=4,m=8,nx=(W+m*2)*N,ny=(H+m*2)*N,g=new THREE.PlaneGeometry(W+m*2,H+m*2,nx,ny);g.rotateX(-PI/2);g.translate(W/2,0,H/2);const p=g.attributes.position,c=new Float32Array(p.count*3),b=new Float32Array(p.count*4),gi=new Float32Array(p.count);
 const GR=[[.10,.21,.045],[.17,.27,.06]],PA=[[.36,.23,.12],[.27,.165,.085]],FO=[.055,.085,.03],SA=[.3,.27,.16];
 for(let i=0;i<p.count;i++){const x=p.getX(i),y=p.getZ(i),jx=x+(vnoise(x*2.3,y*2.3)-.5)*.75,jy=y+(vnoise(x*2.3+40,y*2.3)-.5)*.75,q=x<0||y<0||x>=W||y>=H?'T':at(clamp(jx,0,W-.01),clamp(jy,0,H-.01)),w=wet(x,y),n=vnoise(x*1.1,y*1.1),n2=vnoise(x*5,y*5);
  const tree=x<0||y<0||x>=W||y>=H||trees.has(floor(jy)*W+floor(jx));let k=q===','?V3(PA[0],PA[1],n2):V3(GR[0],GR[1],clamp(n*1.3-.1,0,1));if(tree)k=V3(k,FO,.72);if('Hd'.includes(q))k=PA[1];if(w>.02)k=V3(k,SA,min(1,w*4));const v=.82+n2*.36;
  c[i*3]=k[0]*v;c[i*3+1]=k[1]*v;c[i*3+2]=k[2]*v;b[i*4]=.95;gi[i]=1;if(q===','||'Hd'.includes(q))b[i*4+1]=1;else if(tree)b[i*4+2]=1;p.setY(i,gh(x,y)+(q===','?-.025:0)+(n2-.5)*.035)}
 g.setAttribute('color',new THREE.BufferAttribute(c,3));g.setAttribute('pbr',new THREE.BufferAttribute(b,4));g.setAttribute('gid',new THREE.BufferAttribute(gi,1));g.setAttribute('tex',p);g.computeVertexNormals();const o=new THREE.Mesh(g,MAT.ground);o.receiveShadow=true;o.own=1;world.add(o);
 if(!grid.includes('~'))return;const w=new THREE.PlaneGeometry(W,H);w.rotateX(-PI/2);const wc=new Float32Array(12),wb=new Float32Array(16);for(let i=0;i<4;i++){wc.set([.035,.17,.23],i*3);wb.set([.14,.1,0,0],i*4)}w.setAttribute('color',new THREE.BufferAttribute(wc,3));w.setAttribute('pbr',new THREE.BufferAttribute(wb,4));w.setAttribute('gid',new THREE.BufferAttribute(new Float32Array(4).fill(4),1));const wm=new THREE.Mesh(w,MAT.water);wm.position.set(W/2,-.14,H/2);wm.receiveShadow=true;wm.own=1;world.add(wm)}
let trees=new Set();
/* deeper floors and later nights make everyone tougher; bosses only follow the nights */
function mob(k,x,y,id,el){const f={...FOE[k],z:1},n=S?.fl||1,nt=S?.night||0,boss=BOSSES.includes(k),act=actor(k);if(el){f.hp*=1.9;f.xp*=2;f.g*=2.5;f.z=1.18;ELITE[el].f(f);f.n=ELITE[el].n+' '+f.n.toLowerCase()}
 f.hp=Math.round(f.hp*(boss?1:1+.17*(n-1))*(1+.25*nt));f.d*=(boss?1:1+.155*(n-1))*(1+.15*nt);f.g=Math.round(f.g);world.add(act.root);
 return{k,x,y,id,f,act,el,boss,hp:f.hp,yaw:random()*6.28,walk:random()*6,mv:0,wind:0,swing:-1,st:'idle',tm:0,cd:.4,stun:0,hurt:0,on:0,kx:0,ky:0,poise:0,burn:0,bt:0,slow:0,sum:1.5}}
function load(n,keep){
 mapId='f'+n;const id=mapId+'_';if(!keep||!M.rows)M=n?makeFloor(n,S.seed):HUB;const rows=M.rows,hx=n*37;H=rows.length;W=max(...rows.map(r=>r.length));const crypt=!!M.ceil;
 if(world){scene.remove(world);world.traverse(o=>{if(o.isInstancedMesh)o.dispose();if(o.own)o.geometry.dispose()})}world=new THREE.Group();scene.add(world);if(hero)world.add(hero.root);for(const p of pools){p.src=null;p.f=0}
 grid=[];ents=[];mobs=[];bolts=[];bits=[];floats=[];items=[];lights=[];flames=[];fires=[];dying=[];batch={};trees=new Set();solid=new Float32Array(W*H);let sx=2,sy=2;const todo=[];
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=rows[y][x]||'#';if(isWall(c)||'.,~'.includes(c)){grid.push(c);if(c==='t')trees.add(y*W+x);continue}grid.push(rows[y][x-1]===','||rows[y][x+1]===','||rows[y-1]?.[x]===','&&rows[y+1]?.[x]===','?',':'.');todo.push([c,x,y]);if('TY'.includes(c))trees.add(y*W+x)}
 const wc=new Float32Array(W*H);for(let i=0;i<W*H;i++)wc[i]=grid[i]==='~'?1:0;const wa=(i,j)=>i<0||j<0||i>=W||j>=H?0:wc[j*W+i];wet=(x,y)=>{x-=.5;y-=.5;const i=floor(x),j=floor(y),f=x-i,g=y-j;return smooth(.25,.8,lerp(lerp(wa(i,j),wa(i+1,j),f),lerp(wa(i,j+1),wa(i+1,j+1),f),g)+(vnoise(x*2,y*2)-.5)*.3)};
 const light=(x,h,z,c,i,r,o)=>{const l={x,h,z,c,i,r,...o};lights.push(l);return l},WARM=[1,.56,.22];
 for(const[c,x,y]of todo){const px=x+.5,py=y+.5,h0=gh(px,py),hs=hash(x,y),id2=id+x+'_'+y;if(c==='@'){sx=px;sy=py;continue}
  if(FOE[c]){if(!S||!S.dead[id2])mobs.push(mob(c,px,py,id2,M.elites?.[x+'_'+y]));continue}if(c==='m'&&S&&S.open[id2])continue;
  if(c==='T'||c==='Y'){const s=(c==='T'?.9:.95)+hash(y,x)*.45,v=.8+hs*.4;put(c==='T'?'T'+floor(hs*3):'Y'+(hs>.35?0:1),px+(hash(x+5,y)-.5)*.3,h0,py+(hash(x,y+5)-.5)*.3,{ry:hs*6,s,c:[v,v*(.92+hash(x,y+9)*.16),v]});solid[y*W+x]=SOLID[c];continue}
  const e={k:c,x:px,y:py,id:id2};ents.push(e);solid[y*W+x]=SOLID[c]||0;
  if(NPCS.includes(c)){e.npc=1;e.act=actor(c);e.yaw=PI/2;world.add(e.act.root);e.act.root.position.set(px,h0,py);continue}
  if(c==='c'||c==='C'){e.obj=single('cbase',px,h0,py);e.lid=single('clid',px,h0+.3,py-.18);continue}
  if(c==='m'){e.obj=single('m',px,h0,py);light(px,.45,py,[.3,.85,1],1.3,2.6,{still:1});continue}
  if(c==='A'||c==='R'){single('A',px,h0,py);if(!S||!S.open[id2]){e.em=single(c==='A'?'ember':'heart',px,.95,py);if(c==='R')e.em.scale.setScalar(1.7);e.l=light(px,1.15,py,c==='A'?[1,.5,.15]:[1,.12,.12],c==='A'?7:4,c==='A'?7:4.5,{pri:9})}continue}
  put(c==='S'||c==='P'||c==='L'||c==='l'||c==='F'||c==='o'||c==='r'?c:'peb',px,h0,py,{m:c==='P'?'cut':'fixed',ry:c==='r'?(hs-.5)*.3:0,c:.85+hs*.3});
  if(c==='L')light(px+.25,1.05,py+.05,WARM,5,6.5,{night:1,still:1});if(c==='l'){light(px,1.25,py,WARM,crypt?7:6,7.5);flame(px,.78,py,1)}
  if(c==='F'&&meta.wins){light(px,1.1,py,WARM,15,11,{pri:30});flame(px,.12,py,2.6);flame(px+.16,.12,py+.1,1.7);flame(px-.17,.12,py+.08,1.6)}}
 if(!crypt)for(let y=-7;y<H+7;y++)for(let x=-8;x<W+8;x++){const out=x<0||y<0||x>=W||y>=H,c=out?'T':grid[y*W+x],hs=hash(x+3,y+70),px=x+.5,py=y+.5,h0=gh(px,py);
  if(c==='t'){const q=hash(x+hx,y+11);put(q<.16?'Y'+(q<.1?0:1):'T'+floor(hs*3),px+(hash(x+5,y)-.5)*.3,h0,py+(hash(x,y+5)-.5)*.3,{ry:hs*6,s:.95+hash(y,x+hx)*.42,c:.78+hs*.35});continue}
  if(c==='V'){put('dn',px,.09,py,{m:'floor'});light(px,.6,py,[1,.45,.18],4,4,{});continue}
  if(out){put('T'+floor(hs*3),px,h0,py,{ry:hs*6,s:1+hash(y,x)*.5,c:.7+hs*.3});continue}
  if(c==='#'){put(hs>.5?'rock0':'rock1',px,h0,py,{ry:hs*6,s:.95+hash(y,x)*.4,c:.8+hs*.35});if(hs>.4)put('rock0',px+.35,h0,py+.3,{ry:hs*9,s:.45,c:.9});continue}
  if(c==='d'){const cy=y-1;put(['H0','H1','H2'][y>12?2:x<12?0:1],px,h0*0,cy+.5+.1,{m:'cut'});light(px,1.1,py+1.1,[1,.62,.28],2.6,4.5,{night:1,still:1});flames.push({chim:1,x:px+.75,h:2.75,z:cy+.25,s:1});continue}
  if(c==='G'){put('tomb',px,0,py-.5,{m:'cut'});light(px,.8,py+.8,[.4,.75,1],1.5,3,{night:1,still:1});continue}
  if(c==='.'&&!trees.has(y*W+x)){for(let i=0;i<5;i++){const q=hash(x*9+i,y*7),r=hash(x*5,y*11+i);if(vnoise((x+q)*.6,(y+r)*.6)>.36+i*.05){const gx=x+q,gz=y+r;put(hash(x+i,y*3)>.9?(q>.5?'fl0':'fl1'):'tuft',gx,gh(gx,gz)-.02,gz,{m:'floor',ry:q*6,s:.75+r*.6,c:.75+q*.45})}}if(hs>.92)put('peb',px+.3,h0,py-.2,{m:'floor',ry:hs*9,s:.8+hs*.5})}}
 if(!crypt)ground();else{const TH=M.look==='throne',fc=TH?[.21,.15,.19]:[.2,.235,.25],bc=TH?[.3,.17,.23]:[.26,.32,.34];
  for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=grid[y*W+x],hs=hash(x+11+hx,y+5),v=.75+hs*.5,px=x+.5,py=y+.5,sh=(k)=>k.map(a=>a*v);
   if(c==='#'){let near=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++)if(at(px+i,py+j)!=='#')near=1;if(!near)continue;
    const nb=[[1,0],[-1,0],[0,1],[0,-1]].filter(([a,b])=>at(px+a,py+b)!=='#').length;if(nb===4){put('slab',px,0,py,{m:'floor',c:sh(fc)});put('pil',px,0,py,{m:'cut',c:1});continue}
    put('cap',px,0,py,{c:bc.map(a=>a*v*.62),ry:floor(hs*4)*PI/2});put('wf'+floor(hs*2.99),px,0,py,{c:bc.map(a=>a*(1.5+hs*.5))});continue}
   if(c==='V'){put('dn',px,0,py,{m:'floor'});light(px,.5,py,[1,.45,.18],3,3.5,{});continue}if(c==='U'){put('up',px,0,py,{m:'floor',ry:0});light(px,1.1,py,[.55,.8,1],3,4.5,{still:1});continue}
   put(hs>.72?'slab4':hs>.45?'slab2':'slab',px,(hash(y,x)-.5)*.03,py,{m:'floor',c:sh(fc),ry:hs>.45&&hash(x,y)>.5?PI/2:0});
   if(c===','&&!todo.some(t=>t[1]===x&&t[2]===y&&t[0]!=='@')||c===','&&TH){const hz=at(px-1,py)===','||at(px+1,py)===',';put(hz&&at(px,py-1)!==','?'rugx':'rug',px,.02,py,{m:'floor',c:.8+hs*.3})}
   else if(c==='.'&&!solid[y*W+x]){const op=(a,b)=>at(px+a,py+b)!=='#';let n=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++)n+=op(i,j);
    if(!op(0,-1)&&n>=6&&hs>.5&&!(S&&S.open[id+x+'u'+y])){const e={k:'u',x:px+(hs-.7)*.5,y:py-.18,id:id+x+'u'+y,cell:y*W+x};e.obj=single('u',e.x,0,e.y);e.obj.scale.setScalar(.95+hs*.35);ents.push(e);solid[y*W+x]=.01}
    else if(n===9&&hs>.9)put('bones',px,0,py,{m:'floor',ry:hs*40});else if(n===9&&hs<.06&&!TH&&!todo.some(t=>abs(t[1]-x)<2&&abs(t[2]-y)<2)&&![-1,0,1].some(j=>[-1,0,1].some(i=>solid[(y+j)*W+x+i]>.02))){put('cof',px,0,py,{m:'fixed',ry:hs*3});solid[y*W+x]=.5}}}}
 if(crypt){const g=merge([p('box',[W,.02,H],M.look==='throne'?0x4a3c46:0x46525a,[W/2,-.04,H/2],[0,0,0],{g:12})]),o=new THREE.Mesh(g,MAT.floor);o.receiveShadow=true;o.own=1;world.add(o)}
 flush();
 if(!keep){pl.x=sx;pl.y=sy;pl.a=PI/2;R.fx=sx;R.fz=sy}seenSet=null;miniT=0}
/* ---------- sound ---------- */
let ac;function snd(f0,f1,t,type='square',v=.05){if(!opt.sound)return;try{ac=ac||new AudioContext();if(ac.state==='suspended')ac.resume();const o=ac.createOscillator(),g=ac.createGain(),n=ac.currentTime;o.type=type;o.frequency.setValueAtTime(f0,n);o.frequency.exponentialRampToValueAtTime(max(20,f1),n+t);g.gain.setValueAtTime(v,n);g.gain.exponentialRampToValueAtTime(.0001,n+t);o.connect(g).connect(ac.destination);o.start();o.stop(n+t)}catch{}}
const SFX={swing:()=>snd(320,90,.14,'triangle',.07),hit:()=>snd(190,50,.13,'square',.06),hurt:()=>snd(120,40,.25,'sawtooth',.07),fire:()=>snd(200,900,.25,'sawtooth',.03),coin:()=>{snd(780,790,.07);setTimeout(()=>snd(1170,1180,.12),70)},level:()=>[392,494,587,784].forEach((f,i)=>setTimeout(()=>snd(f,f,.22,'triangle',.08),i*110)),talk:()=>snd(300,340,.05,'triangle',.05),block:()=>snd(1400,700,.07,'square',.04),boom:()=>snd(160,25,.45,'sawtooth',.09),relic:()=>[523,659,988].forEach((f,i)=>setTimeout(()=>snd(f,f,.25,'sine',.08),i*90)),door:()=>snd(80,35,.5,'sawtooth',.06)};

/* ---------- a run: weapons, relics and numbers ---------- */
const NAME={E:'Elder Maren',B:'Bram the smith',h:'Ysolde the herbalist',p:'Pedlar'};
/* d damage, t time per swing, r reach, arc how far to the side it hits (1 = straight ahead only), kb push */
const WEAPON=[{n:'Sword',d:7,t:1,r:1.42,arc:.25,kb:3.2,w:'A balanced blade.'},{n:'Axe',d:11.5,t:1.45,r:1.5,arc:-.25,kb:5.5,w:'Slow and heavy, and hits nearly all around you.'},{n:'Spear',d:7.5,t:1.08,r:2.05,arc:.8,kb:3.6,w:'Long reach, straight ahead only.'},{n:'Daggers',d:4.7,t:.62,r:1.22,arc:.2,kb:1.4,w:'Very fast, very short.'},{n:'Runeblade',d:7,t:1.1,r:1.48,arc:.25,kb:3,w:'Its cuts leave a slow burn.'}];
const ARMOUR=[['Wool cloak',0],['Leather coat',2],['Chain mail',4]];
/* relics. Those with "s" can be taken again and again; the others change how you fight and are found once. */
const RELIC={
might:{s:1,n:'Whetted edge',w:'+3 weapon damage'},vigor:{s:1,n:'Ox heart',w:'+14 health, and heals as much'},focus:{s:1,n:'Bright mind',w:'+8 mana, +5 firebolt damage'},
quick:{s:1,n:'Light grip',w:'12% faster swings'},swift:{s:1,n:'Hare\'s foot',w:'8% faster on your feet'},hide:{s:1,n:'Thick hide',w:'blocks 1 more damage a hit'},
brew:{s:1,n:'Strong brew',w:'potions heal 20 more'},greed:{s:1,n:'Magpie\'s eye',w:'foes drop 40% more gold'},
cinder:{n:'Cinder edge',w:'sword hits set foes alight'},frost:{n:'Frozen fist',w:'every third blow freezes foes'},leech:{n:'Red thirst',w:'each kill heals 3 health'},
twin:{n:'Three tongues',w:'firebolt splits into three'},pierce:{n:'White heat',w:'firebolts pass through foes'},ghost:{n:'Ghost step',w:'roll again twice as soon'},
trail:{n:'Burning heels',w:'rolling leaves fire behind you'},thorns:{n:'Bramble coat',w:'foes that strike you are hurt'},spark:{n:'Storm knot',w:'hits leap to a second foe'},
reach:{n:'Long shadow',w:'your weapon reaches 25% further'},rage:{n:'Last ember',w:'+50% damage below 40% health'},phoenix:{n:'Ash feather',w:'the next killing blow leaves you at half health instead'},
siphon:{n:'Blue vein',w:'weapon hits restore 2 mana'},burst:{n:'Grave powder',w:'slain foes explode'},crit:{n:'Crow\'s eye',w:'1 hit in 5 does double damage'},deflect:{n:'Mirror steel',w:'swings knock enemy bolts back'}};
const fresh=()=>({fl:0,seed:floor(random()*2**31),night:0,x:0,y:0,a:0,hp:1,mp:1,xp:0,lvl:1,gold:0,pot:0,re:0,weapon:0,plus:0,armour:0,b:{},due:[],pick:null,shop:null,bless:0,t:0,kills:0,cin:0,dead:{},open:{},seen:{}});
const b=k=>S.b[k]||0,outfit=()=>{S.pot=2+meta.pot;S.gold=10+25*meta.gold;S.re=meta.re;S.hp=mhp();S.mp=mmp()};
const mhp=()=>44+(S.lvl-1)*4+b('vigor')*14+meta.hp*8,mmp=()=>20+b('focus')*8,need=()=>40+40*S.lvl,rage=()=>b('rage')&&S.hp<mhp()*.4?1.5:1;
const wdmg=(t,p)=>WEAPON[t].d/7*(7*(1+.2*p)+b('might')*3+meta.dmg+(S.lvl-1)*.8),atk=()=>wdmg(S.weapon,S.plus),bolt=()=>11+b('focus')*5+(S.lvl-1)*1.5,def=()=>ARMOUR[S.armour][1]+b('hide');
const wname=(t,p)=>WEAPON[t].n+(p?' +'+p:''),clock=t=>floor(t/60)+':'+String(floor(t%60)).padStart(2,'0'),bank=n=>{meta.cinders+=n;S.cin+=n;keepMeta()};
const bossUp=()=>mobs.find(m=>m.boss);
function door(c){const i=grid.indexOf(c);return i<0?null:[i%W+.5,floor(i/W)+.5]}
/* where the arrow points: the village stair, a boss, or an exit you have already found */
function goalPos(){if(!S)return null;if(!S.fl)return door('V');const k=bossUp();if(k)return k.on?[k.x,k.y]:null;if(S.fl===FLOORS){const e=ents.find(e=>e.k==='A');return e&&[e.x,e.y]}const p=door('V')||door('G');return p&&seenSet?.has(floor(p[1])*W+floor(p[0]))?p:null}
const logs=[];function say(t){logs.push(t);const p=document.createElement('p');p.textContent=t;$('log').append(p);while($('log').children.length>4)$('log').firstChild.remove();setTimeout(()=>p.remove(),7000)}
function hud(){if(!S){$('hud').hidden=true;return}$('hud').hidden=false;const b=(v,m)=>{const f=clamp(Math.ceil(v/m*12),0,12);return'['+'#'.repeat(f)+'.'.repeat(12-f)+'] '};
 const set=(i,t)=>{if($(i).textContent!==t)$(i).textContent=t};set('p-pot','Potion\n'+S.pot);$('p-pot').classList.toggle('off',!S.pot);$('p-fire').classList.toggle('off',S.mp<8);set('hp',(touch?'HP ':'Health ')+b(S.hp,mhp())+Math.ceil(S.hp)+'/'+mhp());set('mp',(touch?'MP ':'Mana   ')+b(S.mp,mmp())+floor(S.mp)+'/'+mmp());set('xp',(touch?('L'+S.lvl).padEnd(3):'Lvl '+String(S.lvl).padEnd(3))+b(S.xp,need())+S.xp+'/'+need());
 const t=S.fl?`Floor ${S.fl} of ${FLOORS}: ${M.name.toLowerCase()}${bossUp()?'. '+FOE[M.boss].n+' bars the way.':S.fl===FLOORS?'. Take the ember.':''}`:'Take the north stair down when you are ready.',q=S.fl?`${S.gold} gold, ${S.pot} potion${S.pot===1?'':'s'}, ${wname(S.weapon,S.plus).toLowerCase()}`:`${meta.cinders} cinders to spend with Bram`;if($('goal').dataset.t!==t+q){$('goal').dataset.t=t+q;$('goal').innerHTML='<b></b><span></span>';$('goal').firstChild.textContent=t;$('goal').lastChild.textContent=q}}
/* only a run under way is saved; dying removes it */
function save(){if(!S||mode==='title'||S.hp<=0||!S.fl)return;Object.assign(S,{x:pl.x,y:pl.y,a:pl.a,tod});store.set('emberwick-run',S)}
let dlgT=0;
function talk(name,txt,opts=[['Farewell']]){mode='talk';dlgT=performance.now();keys.clear();stick=null;held=false;$('pad').hidden=true;document.body.classList.add('talking');$('dn').textContent=name;$('dt').textContent=txt;$('dc').replaceChildren(...opts.map(([t,f,off],i)=>{const b=document.createElement('button');b.textContent=(i+1)+'. '+t;b.disabled=!!off;b.onclick=()=>{if(performance.now()-dlgT<220)return;$('dlg').hidden=true;mode='play';$('pad').hidden=false;document.body.classList.remove('talking');SFX.talk();if(f)f();if(mode==='play'){if(S.due.length)offer()}hud()};return b}));
 $('dlg').hidden=false;$('hint').hidden=true;$('dc').querySelector('button:not(:disabled)')?.focus({preventScroll:true})}
/* ---------- choices: S.due is a queue, so nothing is lost when two arrive at once or the page closes ---------- */
const DUE={level:['Level ','You feel the old fire stir. Choose what grows.',.42],chest:['The relic chest','Three things lie on the velvet. The lid will not stay open for more than one.',.85],boss:['Spoils of the strong','Something of its power is yours to take.',1],shrine:['The shrine drinks','Your blood is worth something here.',.95],tonic:['Ysolde\'s tonic','Three bottles, one swallow. Which?',0]};
function draw3(rare){const o=[],keys=Object.keys(RELIC);while(o.length<3){const want=random()<rare,l=keys.filter(k=>!o.includes(k)&&!(!RELIC[k].s&&S.b[k])&&!!RELIC[k].s!==want),p=l.length?l:keys.filter(k=>RELIC[k].s&&!o.includes(k));o.push(p[floor(random()*p.length)])}return o}
function gainRelic(k){S.b[k]=b(k)+1;if(k==='vigor')S.hp=min(mhp(),S.hp+14);SFX.relic();say(RELIC[k].n+': '+RELIC[k].w+'.')}
function offer(){const d=S.due[0];if(!d)return;const next=()=>{S.due.shift();S.pick=null;save()};
 if(d.startsWith('w')){const[,t,p]=d.split(':').map(Number),W=WEAPON[t],o=wdmg(t,p),c=atk(),per=(t,x)=>Math.round(x/(.35*WEAPON[t].t));return talk(wname(t,p),`${W.w} ${Math.round(o)} damage a hit, about ${per(t,o)} a second.\nYou carry: ${wname(S.weapon,S.plus)}, ${Math.round(c)} a hit, about ${per(S.weapon,c)} a second.`,[['Take it',()=>{S.weapon=t;S.plus=p;SFX.relic();next()}],['Leave it, and pocket 15 gold',()=>{S.gold+=15;SFX.coin();next()}]])}
 const D=DUE[d];S.pick=S.pick||draw3(D[2]);talk(d==='level'?D[0]+(S.lvl-S.due.filter(x=>x==='level').length+1):D[0],D[1],[...S.pick.map(k=>[`${RELIC[k].n}: ${RELIC[k].w}${b(k)?` (have ${b(k)})`:''}`,()=>{gainRelic(k);next()}]),...(S.re?[[`Lucky coin: draw again (${S.re} left)`,()=>{S.re--;S.pick=draw3(D[2])}]]:[])])}
const due=(k,ms=700)=>{S.due.push(k);setTimeout(()=>{if(mode==='play'&&S.due.length)offer()},ms)};
function gain(x){S.xp+=x;let u=0;while(S.xp>=need()){S.xp-=need();S.lvl++;S.hp=min(mhp(),S.hp+mhp()*.12);due('level');u=1}if(u){SFX.level();say('Level '+S.lvl+'.')}}
const loot=()=>`w:${1+floor(random()*4)}:${Math.ceil(S.fl/2)-1+(random()<.35?1:0)}`;

function puff(x,y,h,c,n=12,sp=1){for(let i=0;i<n;i++){const a=random()*6.28,v=(.4+random()*1.8)*sp;bits.push({x,z:y,h,vx:cos(a)*v,vz:sin(a)*v,vh:1+random()*2.4,l:.35+random()*.5,s:.05+random()*.05,c,g:7})}}
function float(x,y,h,s,c){floats.push({x,y,h,s,c,l:.9})}
const heal=n=>{n=Math.round(min(n,mhp()-S.hp));if(n>0){S.hp+=n;float(pl.x,pl.y,1.5,'+'+n,'heal')}};
function drink(){if(mode!=='play')return;if(!S.pot)return say('You have no potions.');if(S.hp>=mhp())return say('You are already at full health.');S.pot--;heal(35+b('brew')*20);puff(pl.x,pl.y,.6,[90,255,130],16,.6);snd(400,700,.2,'sine',.08)}
/* plain loss of health: burns, sparks and blasts, with no stagger and no further relic effects */
function chip(m,d,c='hit'){if(m.gone)return;d=max(1,Math.round(d));m.hp-=d;m.hurt=.1;m.on=1;float(m.x,m.y,1.4,'-'+d,c);if(m.hp<=0)kill(m);else half(m)}
function damage(m,d,a,kb,o={}){if(m.gone)return;
 /* a crypt guard's shield stops everything from the front except a heavy blow, or a blow while it swings */
 if(m.k==='v'&&!o.big&&m.st!=='wind'&&m.stun<=0&&m.on&&cos(a-(m.ya??0))<-.3){SFX.block();float(m.x,m.y,1.4,'block','dim');m.kx+=cos(a);m.ky+=sin(a);puff(m.x-cos(a)*.3,m.y-sin(a)*.3,.6,C.white,4);return}
 d=max(1,Math.round(d*rage()*(.85+random()*.3)));const cr=b('crit')&&random()<.2;if(cr)d*=2;m.hp-=d;m.hurt=.14;m.on=1;
 /* a stagger interrupts the foe, which then shrugs off blows for a while */
 if(!m.boss&&(time>m.poise||o.big&&m.k==='v')){m.poise=time+1.5;m.stun=.32;m.st='idle';m.wind=0}const q=kb*(m.boss?.3:m.f.z>1.3?.5:1);m.kx+=cos(a)*q;m.ky+=sin(a)*q;
 if(o.big&&b('frost')){if(m.boss)m.slow=2.2;else{m.stun=max(m.stun,1.3);m.slow=2.6;m.st='idle';m.wind=0}puff(m.x,m.y,.5,C.ice,12)}
 if(o.sword){if(b('cinder')||S.weapon===4)m.burn=max(m.burn,b('cinder')&&S.weapon===4?4:2.4);if(b('siphon'))S.mp=min(mmp(),S.mp+2)}
 float(m.x,m.y,1.4,(cr?'!-':'-')+d+'-',cr?'warn':'hit');puff(m.x,m.y,.55,m.f.c,8);SFX.hit();
 if(b('spark')){const t=mobs.filter(e=>e!==m&&!e.gone&&hypot(e.x-m.x,e.y-m.y)<3.2&&los(m.x,m.y,e.x,e.y)).sort((p,q)=>hypot(p.x-m.x,p.y-m.y)-hypot(q.x-m.x,q.y-m.y))[0];if(t){for(let i=1;i<8;i++)bits.push({x:lerp(m.x,t.x,i/8)+(random()-.5)*.2,z:lerp(m.y,t.y,i/8)+(random()-.5)*.2,h:.7,vx:0,vz:0,vh:0,l:.22,s:.07,c:C.ghost,g:0});chip(t,d*.4)}}
 if(m.hp<=0)kill(m);else half(m)}
/* bosses change at half health */
function half(m){if(!m.boss||m.called||m.hp>m.f.hp/2)return;m.called=1;shake=.6;SFX.boom();puff(m.x,m.y,.6,m.f.c,40,1.4);
 if(m.k==='K'){say('"Boys! BOYS!" Grub whistles through his teeth.');summon('g',m);summon('a',m)}else if(m.k==='W'){say('The warden\'s ribs glow. Bone splinters fly from every blow.');m.f.cd*=.8}else{say('"Rise, my court." The King calls his guard.');summon('k',m);summon('k',m);m.f.sp*=1.15}}
function summon(k,by){for(let i=0;i<20;i++){const a=random()*6.28,r=1.2+random()*1.4,x=by.x+cos(a)*r,y=by.y+sin(a)*r;if(blocked(x,y,.3)||!los(by.x,by.y,x,y))continue;const m=mob(k,x,y,'');m.on=1;m.by=by;m.cd=1;m.hp=m.f.hp=Math.round(m.f.hp*.55);m.f.xp=2;m.f.g=0;mobs.push(m);puff(x,y,.3,C.hex,22);return m}}
function drop(x,y,g,hp=.16){g=Math.round(g*(1+.4*b('greed')));const n=clamp(Math.round(g/6)+1,1,9);if(g>0)for(let i=0;i<n;i++)item('coin',x,y,Math.ceil(g/n));if(random()<hp)item('heart',x,y,8+S.fl)}
function item(k,x,y,v){const a=random()*6.28,o=single(k,x,.5,y);items.push({k,x,y,h:.5,vx:cos(a)*1.5,vy:sin(a)*1.5,vh:2.5,v,o,t:0})}
function kill(m){if(m.gone)return;m.gone=1;mobs.splice(mobs.indexOf(m),1);dying.push(Object.assign(m,{die:0,wind:0}));if(m.tele)m.tele.visible=false;if(m.id)S.dead[m.id]=1;S.kills++;puff(m.x,m.y,.5,m.f.c,26);if(!m.by)drop(m.x,m.y,m.f.g+floor(random()*3),m.el?1:.16);
 if(b('leech'))heal(3);if(m.el||m.boss)say(m.f.n+' falls.');
 if(b('burst')){puff(m.x,m.y,.4,C.fire,20,1.4);SFX.boom();for(const e of mobs.slice())if(hypot(e.x-m.x,e.y-m.y)<1.7)chip(e,9+S.lvl*2)}
 if(m.k==='e'||m.el==='burning')fires.push({x:m.x,y:m.y,l:3,d:m.f.d*.35,foe:1,t:.5});
 if(m.el)bank(3);
 if(m.boss||m.k==='n')for(const e of mobs.slice())if(e.by===m){e.hp=0;kill(e)}
 if(m.boss){bank(12+S.fl);shake=.8;SFX.boom();heal(mhp()*.25);item('potion',m.x,m.y,1);S.due.push(loot());due('boss',1300);say(m.k==='X'?'The Hollow King crumbles. The ember glows behind him.':'The way down is open.')}
 gain(m.f.xp);save()}
function blast(m){m.gone=0;SFX.boom();shake=max(shake,.5);puff(m.x,m.y,.4,C.fire,46,1.7);const d=hypot(pl.x-m.x,pl.y-m.y);if(d<m.f.re+.25)hurtMe(m.f.d,m.f.n,Math.atan2(pl.y-m.y,pl.x-m.x));for(const e of mobs.slice())if(e!==m&&hypot(e.x-m.x,e.y-m.y)<1.9)chip(e,m.f.d*1.6,'ouch');m.f.xp=5;m.f.g=0;if(mode==='play')kill(m)}
function smash(e){S.open[e.id]=1;ents.splice(ents.indexOf(e),1);world.remove(e.obj);solid[e.cell]=0;puff(e.x,e.y,.25,[190,110,60],18);snd(500,120,.12,'square',.05);if(random()<.55)drop(e.x,e.y,2+floor(random()*4),.08)}
function hurtMe(d,n,a,m){if(pl.inv>0||mode!=='play')return;d=max(1,Math.round(d*(.85+random()*.3))-def());S.hp-=d;R.flash=.8;shake=.5;if(touch)navigator.vibrate?.(35);pl.hurt=.15;pl.inv=.45;SFX.hurt();float(pl.x,pl.y,1.5,'-'+d,'ouch');if(a!==undefined)step(pl,cos(a)*.18,sin(a)*.18,.2);
 if(m){if(m.el==='vampiric'){m.hp=min(m.f.hp,m.hp+d*2);puff(m.x,m.y,.8,C.red,10)}if(m.el==='burning')fires.push({x:pl.x,y:pl.y,l:2.4,d:m.f.d*.35,foe:1,t:.6});if(b('thorns'))chip(m,7+S.lvl*2)}
 if(S.hp<=0){if(b('phoenix')){delete S.b.phoenix;S.hp=Math.round(mhp()/2);pl.inv=1.6;puff(pl.x,pl.y,.6,C.fire,50,1.5);SFX.level();say('The ash feather burns away, and you stand again.')}else die(n)}}
const tally=()=>`${S.kills} foes felled, level ${S.lvl}, ${clock(S.t)} on the clock.\nRelics: ${Object.keys(S.b).filter(b).map(k=>RELIC[k].n+(b(k)>1?' x'+b(k):'')).join(', ')||'none'}.`;
function die(n){S.hp=0;store.del('emberwick-run');meta.runs++;meta.best=max(meta.best,S.fl);keepMeta();talk('You fall',`${n} ended this run on floor ${S.fl} of ${FLOORS}.\n${tally()}\n\nYou keep the ${S.cin} cinders you gathered. Bram can use them.`,[['Wake by the hearth',home]])}
function home(){const night=S?.night||0;S=fresh();S.night=night;outfit();store.del('emberwick-run');Object.assign(pl,{swing:-1,roll:-1,cast:0,hurt:0,inv:0});tod=meta.wins?.3:.69;load(0)}
/* one floor down: a fresh floor, a little breath back, and a few cinders */
function descend(){SFX.door();const n=S.fl+1;if(n===1)outfit();else{bank(1+S.fl);heal(mhp()*.1)}Object.assign(S,{fl:n,dead:{},open:{},seen:{},shop:null});meta.best=max(meta.best,n);keepMeta();tod=[0,.7,.73,.77][n]||.8;load(n);const el=Object.keys(M.elites||{}).length;say(`Floor ${n}: ${M.name.toLowerCase()}.`);if(bossUp())say('Something large is breathing down here.');else if(el)say(`You sense ${el===1?'a marked foe':el+' marked foes'} on this floor.`);save()}
const mouse={x:0,y:0,on:false};
function aim(range){if(mouse.on){const[x,z]=toGround(mouse.x,mouse.y);pl.a=Math.atan2(z-pl.y,x-pl.x);return}let b=null,bd=range;for(const m of mobs){const d=hypot(m.x-pl.x,m.y-pl.y);if(d<bd&&los(pl.x,pl.y,m.x,m.y)){b=m;bd=d}}if(b)pl.a=Math.atan2(b.y-pl.y,b.x-pl.x)}
function attack(){if(mode!=='play'||pl.swing>=0||pl.roll>=0)return;aim(2.4);pl.combo=pl.comboT>0?(pl.combo+1)%3:0;pl.swing=0;pl.struck=0;SFX.swing()}
function strike(){const W=WEAPON[S.weapon],big=pl.combo===2,r=W.r*(big?1.2:1)*(b('reach')?1.25:1),arc=big?min(W.arc-.35,.6):W.arc,hits=(dx,dy,d)=>d<.5||(dx*cos(pl.a)+dy*sin(pl.a))/d>arc;let n=0;for(const m of mobs.slice()){const dx=m.x-pl.x,dy=m.y-pl.y,d=hypot(dx,dy);if(d<r+m.f.sz*m.f.z&&hits(dx,dy,d)&&los(pl.x,pl.y,m.x,m.y)){damage(m,atk()*(big?1.5:1),Math.atan2(dy,dx),W.kb*(big?1.8:1),{sword:1,big});n++}}
 if(b('deflect'))for(const o of bolts)if(o.foe){const dx=o.x-pl.x,dy=o.y-pl.y,d=hypot(dx,dy);if(d<r+.5&&hits(dx,dy,d)){o.foe=0;o.a+=PI;o.l=1.6;o.d*=2.5;o.src.c=[1,.5,.15];SFX.block()}}
 for(const e of ents.slice())if(e.k==='u'){const dx=e.x-pl.x,dy=e.y-pl.y,d=hypot(dx,dy);if(d<r&&(dx*cos(pl.a)+dy*sin(pl.a))/d>min(arc,.1))smash(e)}if(n)shake=max(shake,big?.3:.14)}
function fire(){if(mode!=='play'||pl.cast>0||pl.roll>=0)return;if(S.mp<8){say('Not enough mana for a firebolt.');pl.cast=.2;return}aim(9);S.mp-=8;pl.cast=.35;SFX.fire();for(const o of b('twin')?[-.22,0,.22]:[0])bolts.push(shot(pl.x+cos(pl.a)*.45,pl.y+sin(pl.a)*.45,pl.a+o,{l:1.6,d:bolt()*(b('twin')?.7:1),hit:new Set()}))}
function shot(x,y,a,o){const b={x,y,a,h:.6,...o};b.o=single('ember',x,.6,y);b.o.castShadow=false;b.o.scale.setScalar(b.foe?.9:1.1);b.src={x,h:.7,z:y,c:b.foe?[.35,.75,1]:[1,.5,.15],i:6,r:5,pri:60,fast:1,still:1};lights.push(b.src);return b}
function roll(){if(mode!=='play'||pl.roll>=0||pl.rollCd>0)return;const[f,r]=wish();pl.ra=f||r?Math.atan2(f,r):pl.a;pl.roll=0;pl.rollCd=b('ghost')?.4:.8;pl.inv=max(pl.inv,.36);pl.a=pl.ra;pl.swing=-1;puff(pl.x,pl.y,.05,[150,130,100],6,.5);snd(160,320,.12,'triangle',.05)}
function blocked(x,y,r){for(const[a,b]of[[-r,-r],[r,-r],[-r,r],[r,r]]){const c=at(x+a,y+b);if(isWall(c)||c==='~')return true}const X=floor(x),Y=floor(y);for(let j=Y-1;j<=Y+1;j++)for(let i=X-1;i<=X+1;i++)if(i>=0&&j>=0&&i<W&&j<H){const s=solid[j*W+i];if(s>.02&&hypot(x-i-.5,y-j-.5)<s+r)return true}return false}
function step(o,dx,dy,r){const x=o.x,y=o.y;if(!blocked(x+dx,y,r))o.x+=dx;if(!blocked(o.x,y+dy,r))o.y+=dy;
 /* slide around round obstacles instead of sticking to them */
 if(o.x===x&&o.y===y&&(dx||dy)){const l=hypot(dx,dy);for(const s of[.8,-.8,1.3,-1.3]){const a=Math.atan2(dy,dx)+s,ex=cos(a)*l*.7,ey=sin(a)*l*.7;if(!blocked(x+ex,y+ey,r)){o.x+=ex;o.y+=ey;return}}}}
function target(){let b=null,bd=1.45;for(const e of ents){if(!'EBhpcCRmFSA'.includes(e.k)||S.open[e.id])continue;const d=hypot(e.x-pl.x,e.y-pl.y)-(e.k==='F'?.35:0);if(d<bd){b=e;bd=d}}
 for(let j=-1;j<2;j++)for(let i=-1;i<2;i++){const x=floor(pl.x)+i,y=floor(pl.y)+j,c=at(x+.5,y+.5);if('dGV'.includes(c)){const d=hypot(x+.5-pl.x,y+.5-pl.y);if(d<min(bd,1.25)){bd=d;b={k:c,cell:y*W+x,x:x+.5,y:y+.5}}}}return b}
const HINT={E:'Talk to Elder Maren',B:'Spend cinders with Bram',h:'Talk to Ysolde',p:'Trade with the pedlar',c:'Open the relic chest',C:'Open the chest',R:'Kneel at the blood shrine',m:'Eat the mooncap',F:'Look at the hearth',S:'Read the sign',A:'Take the ember',d:'Knock',G:'Go down',V:'Go down'};
function use(){if(mode!=='play')return;const e=target();if(e)USE[e.k](e)}
/* Bram's forge: small, lasting advantages, bought with cinders */
const FORGE=[['hp','Thicker cloak: +8 health',5,l=>12+12*l],['dmg','Better whetstone: +1 weapon damage',5,l=>15+15*l],['pot','Spare flask: +1 potion at the start',2,l=>20+25*l],['gold','Heavy purse: +25 gold at the start',3,l=>12+12*l],['re','Lucky coin: draw a choice again, +1 a run',3,l=>18+18*l],['wpn','The old armoury: choose your first weapon',1,()=>30]];
const forge=()=>talk(NAME.B,`Bring me cinders and I will send you down better made. You have ${meta.cinders}.`,[...FORGE.filter(([k,,m])=>meta[k]<m).map(([k,t,m,c])=>[`${t} (${meta[k]}/${m}), ${c(meta[k])} cinders`,()=>{meta.cinders-=c(meta[k]);meta[k]++;keepMeta();outfit();SFX.relic();forge()},meta.cinders<c(meta[k])]),...(meta.wpn?[[`First weapon: ${WEAPON[S.weapon].n.toLowerCase()} (change)`,()=>{S.weapon=(S.weapon+1)%4;forge()}]]:[]),['Leave']]);
const price=()=>({pot:12+2*S.fl,relic:70+12*S.fl,weapon:35+7*S.fl,armour:S.armour?110:55});
const shop=()=>{if(!S.shop){S.shop={r:draw3(.7).slice(0,1),w:loot()};save()}const P=price(),T=S.shop,[,t,p]=(T.w||'w:0:0').split(':').map(Number),buy=(c,f)=>()=>{S.gold-=c;f();SFX.coin();save();if(!S.due.length)shop()};
 talk('The pedlar',`"Dangerous roads. Fair prices." You have ${S.gold} gold.`,[[`Potion: ${P.pot} gold (you have ${S.pot})`,buy(P.pot,()=>S.pot++),S.gold<P.pot],...T.r.map(k=>[`${RELIC[k].n}, ${RELIC[k].w}: ${P.relic} gold`,buy(P.relic,()=>{T.r=T.r.filter(x=>x!==k);gainRelic(k)}),S.gold<P.relic]),...(T.w?[[`${wname(t,p)}, ${Math.round(wdmg(t,p))} damage a hit: ${P.weapon} gold`,buy(P.weapon,()=>{S.weapon=t;S.plus=p;T.w=null}),S.gold<P.weapon]]:[]),...(S.armour<2?[[`${ARMOUR[S.armour+1][0]}, blocks ${ARMOUR[S.armour+1][1]} a hit: ${P.armour} gold`,buy(P.armour,()=>S.armour++),S.gold<P.armour]]:[]),['Leave']])};
const down=()=>{const k=bossUp();if(k)return say(FOE[k.k].n+' still bars the way.');descend()};
const USE={
E(){talk(NAME.E,meta.wins?`You brought it home once, and the hearth still burns. But the hall below never stays empty for long.${S.night?`\n\nTonight is night ${S.night+1}: foes are ${S.night*25}% tougher and hit ${S.night*15}% harder.`:''}`:'The Hollow King took our ember down nine floors, and the ground shifts every time we go looking. Nobody walks the same way twice. If you fall, the hearth pulls you back, but only the cinders come with you.',[...(meta.wins?[['Choose the night: '+(S.night+1)+' of '+(min(meta.wins,9)+1),()=>{S.night=(S.night+1)%(min(meta.wins,9)+1);USE.E()}]]:[]),['How have I done so far?',()=>talk(NAME.E,`${meta.runs} run${meta.runs===1?'':'s'}, deepest floor ${meta.best} of ${FLOORS}, the ember brought home ${meta.wins} time${meta.wins===1?'':'s'}.`)],['Any advice?',()=>talk(NAME.E,'Red circles mean a blow is coming: roll. Relic chests are guarded by marked foes. A shield will not stop your third blow. And let the burning slimes run at someone else.')],['Farewell']])},
B(){forge()},
h(){if(S.bless)return talk(NAME.h,'One tonic a night. Two and your hair falls out. Go on, before it wears off.');talk(NAME.h,'I brew one tonic before each descent. It lasts until you do not.',[['Drink a tonic',()=>{S.bless=1;S.due.push('tonic')}],['Not yet']])},
p(){shop()},
c(e){S.open[e.id]=1;SFX.coin();puff(e.x,e.y,.5,C.gold,24);S.due.push('chest');offer();save()},
C(e){S.open[e.id]=1;SFX.coin();puff(e.x,e.y,.5,C.gold,16);const g=12+S.fl*4+floor(random()*12);S.gold+=g;if(random()<.5){S.pot++;say(`The chest holds ${g} gold and a potion.`);save()}else{say(`The chest holds ${g} gold and a weapon.`);S.due.push(loot());offer();save()}},
R(e){const c=Math.ceil(mhp()*.3);talk('The blood shrine',`The stone is warm, and thirsty. It asks for ${c} health and offers a relic.`,[[`Give ${c} health`,()=>{S.hp-=c;S.open[e.id]=1;e.em.visible=false;lights=lights.filter(l=>l!==e.l);SFX.hurt();R.flash=.8;puff(pl.x,pl.y,.6,C.red,30);S.due.push('shrine');save()},S.hp<=c],['Step away']])},
m(e){if(S.hp>=mhp())return say('The mooncap can wait until you are hurt.');world.remove(e.obj);S.open[e.id]=1;ents.splice(ents.indexOf(e),1);heal(mhp()*.4);S.mp=mmp();SFX.level();puff(e.x,e.y,.2,C.ghost,20);say('The mooncap tastes of cold water. You feel better.');save()},
F(){talk(meta.wins?'The village hearth':'The cold hearth',meta.wins?'It is warm. People will gather here tonight.':'Grey ash, and a hollow where the ember used to sit.')},
S(){talk('Signpost','North: the stair. Three floors of wildwood, three of crypt, three of the hollow hall.\nBelow that, nobody has come back to say.')},
A(){if(bossUp())return talk('The ember','Heat pushes you back. The King still holds it.');win()},
d(){talk('A closed door','Nobody answers. Too cold to get up, probably.')},
G(){down()},V(){down()}};
function win(){SFX.level();meta.runs++;meta.wins++;bank(30+10*S.night);keepMeta();store.del('emberwick-run');puff(pl.x,pl.y,.8,C.fire,60);const t=tally(),c=S.cin,n=S.night;talk('The hearth burns',`You carry the ember up nine floors and set it down where it belongs. Flame climbs, and the long dusk breaks into morning.\n\n${t}\nYou bring home ${c} cinders.\n\nNight ${min(n+2,meta.wins+1)} is open now, for anyone who asks Elder Maren.`,[['Walk in the morning light',()=>{home();tod=.27;S.night=min(n+1,meta.wins,9)}]])}

/* ---------- input ---------- */
const keys=new Set();let stick=null,held=false;const STICK=46;
const wish=()=>{const k=c=>keys.has(c)?1:0;let f=k('KeyS')+k('ArrowDown')-k('KeyW')-k('ArrowUp'),r=k('KeyD')+k('ArrowRight')-k('KeyA')-k('ArrowLeft');if(stick){f+=stick.dy;r+=stick.dx}return[f,r]};
addEventListener('keydown',e=>{if(e.ctrlKey||e.metaKey||e.altKey)return;const k=e.code;
 if(mode==='talk'){const b=[...$('dc').children];if(/^Digit[1-9]$/.test(k))b[+k[5]-1]?.click();else if(k==='KeyE'&&!e.repeat)(b.includes(document.activeElement)?document.activeElement:b.find(x=>!x.disabled))?.click();
  else if(k==='ArrowDown'||k==='ArrowUp'){e.preventDefault();const o=b.filter(x=>!x.disabled),i=o.indexOf(document.activeElement);o[(i+(k==='ArrowDown'?1:-1)+o.length)%o.length]?.focus()}else if(k==='Escape'&&S.hp>0&&!S.due.length&&$('dn').textContent!=='The hearth burns')b[b.length-1].click();return}
 if(mode!=='play')return;if(k==='Space'||k.startsWith('Arrow')){e.preventDefault();if(e.target.tagName==='BUTTON')e.target.blur()}
 keys.add(k);if(e.repeat)return;if(k==='Space'){mouse.on=false;attack()}if(k==='KeyE')use();if(k==='KeyF')fire();if(k==='KeyQ')drink();if(k==='KeyC')sheet();if(k.startsWith('Shift'))roll();if(k==='KeyM')$('mini').hidden=!$('mini').hidden});
addEventListener('keyup',e=>keys.delete(e.code));addEventListener('blur',()=>{keys.clear();held=false});
const cv=$('c'),at2=e=>{const b=cv.getBoundingClientRect();mouse.x=e.clientX-b.left;mouse.y=e.clientY-b.top};
cv.addEventListener('contextmenu',e=>e.preventDefault());
cv.addEventListener('pointerdown',e=>{if(mode!=='play')return;document.activeElement?.blur?.();if(e.pointerType==='touch'){if(stick)return;try{cv.setPointerCapture(e.pointerId)}catch{}mouse.on=false;stick={id:e.pointerId,x:e.clientX,y:e.clientY,dx:0,dy:0,t:performance.now(),far:0};return}at2(e);mouse.on=true;if(e.button===2)fire();else{held=true;attack()}});
cv.addEventListener('pointermove',e=>{if(stick?.id===e.pointerId){/* a floating stick: it starts where the thumb lands and follows when the thumb slides past its edge */
  let x=e.clientX-stick.x,y=e.clientY-stick.y;const l=hypot(x,y);stick.far=max(stick.far,l);if(l>STICK){const q=1-STICK/l;stick.x+=x*q;stick.y+=y*q;x-=x*q;y-=y*q}const m=min(1,l/STICK),s=m<.18?0:.35+.65*(m-.18)/.82;stick.dx=l?x/hypot(x,y)*s:0;stick.dy=l?y/hypot(x,y)*s:0}else if(e.pointerType!=='touch'){at2(e);mouse.on=true}});
for(const t of['pointerup','pointercancel'])addEventListener(t,e=>{if(ac?.state==='suspended')ac.resume();if(stick?.id===e.pointerId){const tap=t==='pointerup'&&stick.far<10&&performance.now()-stick.t<250;stick=null;if(tap)use()}if(e.pointerType!=='touch')held=false});
cv.addEventListener('wheel',e=>{e.preventDefault();R.zoom=clamp(R.zoom*(1+Math.sign(e.deltaY)*.08),4.5,11)},{passive:false});
for(const[i,f]of[['p-use',use],['p-pot',drink],['p-fire',fire],['p-roll',roll],['p-hit',attack]]){const b=$(i),up=()=>{b.classList.remove('down');if(i==='p-hit')held=false};b.addEventListener('pointerdown',e=>{e.preventDefault();mouse.on=false;b.classList.add('down');if(i==='p-hit')held=true;f()});for(const t of['pointerup','pointercancel','lostpointercapture'])b.addEventListener(t,up);b.addEventListener('contextmenu',e=>e.preventDefault())}
/* the first touch on a laptop with a touch screen also brings up the touch controls */
addEventListener('pointerdown',e=>{if(e.pointerType==='touch'&&!touch){touch=R.touch=true;document.body.classList.add('touch');resizeGfx($('view'))}},true);
for(const t of['gesturestart','dblclick'])document.addEventListener(t,e=>e.preventDefault(),{passive:false});
document.addEventListener('visibilitychange',()=>{if(document.hidden){save();keys.clear();stick=null;held=false}});addEventListener('pagehide',()=>save());
cv.addEventListener('webglcontextrestored',()=>resizeGfx($('view')));
const sheet=()=>{if(mode==='play')talk('Your character',`Level ${S.lvl}, ${S.xp} of ${need()} xp\n${wname(S.weapon,S.plus)}: ${Math.round(atk())} damage a hit\nFirebolt: ${Math.round(bolt())} damage for 8 mana\n${ARMOUR[S.armour][0]}: ${def()} damage blocked a hit\n${S.gold} gold, ${S.pot} potions${S.re?`, ${S.re} lucky coin${S.re>1?'s':''}`:''}, ${meta.cinders} cinders\n\n${Object.keys(S.b).filter(b).map(k=>RELIC[k].n+(b(k)>1?' x'+b(k):'')+': '+RELIC[k].w).join('\n')||'No relics yet.'}`,[...(S.pot&&S.hp<mhp()?[['Drink a potion',drink]]:[]),['Close']])};

const GOALS='Nine floors, new every time. Find the stair on each one, and choose relics as you go. Death ends the run.\n\n';
const HELP=()=>GOALS+(touch?'Walk: put your left thumb down anywhere and drag\nAttack: tap, or hold to keep swinging. Every third hit is a heavy blow\nFire: a firebolt, costs 8 mana\nRoll: dodges in the direction you are walking\nA yellow button appears when there is someone or something to use.\n\nAttack and Fire aim at the nearest enemy. A red circle under an enemy means a blow is coming. Roll out of it.':'Move: W A S D or arrows\nAim: mouse\nSword: left click or space. Every third hit is a heavy blow\nFirebolt: right click or F\nRoll: shift\nUse and talk: E\nPotion: Q\nCharacter: C, map: M, zoom: mouse wheel\n\nA red circle under an enemy means a blow is coming. Roll out of it.');
const help=()=>{if(mode==='play')talk('Controls',HELP(),[['Close']])};
function applyOpt(){R.size=opt.size;R.solid=[.23,.62,.82][opt.look];R.zoom=[5,6.1,7.6][opt.view];R.minw=[5,6.1,7.6][opt.view];for(const l of[lantern,...pools.slice(0,2).map(p=>p.l)])l.castShadow=opt.shadows;resizeGfx($('view'))}
const options=()=>{if(mode!=='play')return;const keep=()=>{try{localStorage.setItem('emberwick-opt2',JSON.stringify(opt))}catch{}applyOpt();options()};talk('Options','Your run saves in this browser as you play, until it ends.',[
 ['Character size: '+['small','medium','large'][opt.size],()=>{opt.size=(opt.size+1)%3;keep()}],['Look: '+['mostly letters','balanced','mostly 3D'][opt.look],()=>{opt.look=(opt.look+1)%3;keep()}],['View: '+['close','normal','far'][opt.view],()=>{opt.view=(opt.view+1)%3;keep()}],['Torch shadows: '+(opt.shadows?'on':'off (faster)'),()=>{opt.shadows=!opt.shadows;keep()}],['Sound: '+(opt.sound?'on':'off'),()=>{opt.sound=!opt.sound;keep()}],
 ['Copy this view as plain text',()=>{navigator.clipboard.writeText(frameText()).then(()=>say('Copied. Paste it anywhere with a fixed-width font.'),()=>say('The browser refused the copy.'))}],
 ...(S.fl?[['Give up this run',()=>talk('Give up?','The run ends here. You keep your cinders.',[['Keep playing'],['Return to the hearth',()=>{meta.runs++;keepMeta();home()}]])]]:[]),['Close']])};
$('m-char').onclick=sheet;$('m-help').onclick=help;$('m-opt').onclick=options;
const full=()=>document.fullscreenElement?document.exitFullscreen():document.documentElement.requestFullscreen({navigationUI:'hide'}).catch(()=>say('This browser refused full screen.'));
$('m-menu').onclick=()=>{if(mode==='play')talk('Menu',M.name+', level '+S.lvl,[['Character',sheet],['Controls',help],['Options',options],[$('mini').hidden?'Show map':'Hide map',()=>{$('mini').hidden=!$('mini').hidden}],...(document.fullscreenEnabled?[[document.fullscreenElement?'Leave full screen':'Full screen',full]]:[]),['Back to the game']])};

/* ---------- simulation ---------- */
let miniT=0;
function minimap(){const s=S.seen[mapId]||(S.seen[mapId]=[]);const px=floor(pl.x),py=floor(pl.y);if(!seenSet||seenSet.m!==mapId||seenSet.s!==s){seenSet=new Set(s);seenSet.m=mapId;seenSet.s=s}
 for(let y=py-5;y<=py+5;y++)for(let x=px-5;x<=px+5;x++){const i=y*W+x;if(x>=0&&y>=0&&x<W&&y<H&&(x-px)**2+(y-py)**2<28&&!seenSet.has(i)&&(!M.ceil||los(pl.x,pl.y,x+.5+(pl.x-x-.5)*.25,y+.5+(pl.y-y-.5)*.25)||(x-px)**2+(y-py)**2<3)){seenSet.add(i);s.push(i)}}
 const g=goalPos(),em={};for(const e of ents)em[floor(e.y)*W+floor(e.x)]=e.k;let o='';const ar='>v<^'[(Math.round(pl.a/(PI/2))%4+4)%4],w=touch||innerWidth<600?6:9,vh=touch?innerHeight<480?3:4:5;
 for(let y=py-vh;y<=py+vh;y++){for(let x=px-w;x<=px+w;x++){const i=y*W+x;if(x===px&&y===py)o+=`<b>${ar}</b>`;else if(g&&floor(g[0])===x&&floor(g[1])===y)o+='<b>*</b>';else if(x<0||y<0||x>=W||y>=H||!seenSet.has(i))o+=' ';else{const c=grid[i],e=em[i];o+=e==='T'||e==='Y'?'t':(e==='c'||e==='C')&&!S.open[mapId+'_'+x+'_'+y]?'<i>$</i>':NPCS.includes(e||'?')?'<i>&amp;</i>':e==='R'&&!S.open[mapId+'_'+x+'_'+y]?'<b>%</b>':e==='m'?'<i>+</i>':c==='V'||c==='G'?'<b>&gt;</b>':isWall(c)?'#':c==='~'?'~':c===','?':':' '}}o+='\n'}$('mini').innerHTML=o}

let seenSet=null;const turnTo=(a,b,t)=>a+(((b-a+PI*9)%(PI*2))-PI)*t;
function update(dt){time+=dt;U.uT.value=time;
 if(mode==='title')return;if(mode==='play'||mode==='talk')tod=(tod+dt/(tod>.2&&tod<.8?420:260))%1;
 R.flash=max(0,R.flash-dt*2.2);shake=max(0,shake-dt*2);
 for(const b of bits){b.l-=dt;b.x+=b.vx*dt;b.z+=b.vz*dt;b.h+=b.vh*dt;b.vh-=b.g*dt;if(b.h<.03&&b.g>0){b.h=.03;b.vh*=-.4;b.vx*=.6;b.vz*=.6}}bits=bits.filter(b=>b.l>0);
 for(const f of floats){f.l-=dt;f.h+=dt*.7}floats=floats.filter(f=>f.l>0);
 for(const m of dying){m.die+=dt/.7;if(m.die>=1)world.remove(m.act.root)}dying=dying.filter(m=>m.die<1);
 if(mode!=='play')return;
 S.t+=dt;if(held)attack();pl.inv-=dt;pl.hurt-=dt;pl.rollCd-=dt;pl.comboT-=dt;pl.cast=max(0,pl.cast-dt);S.mp=min(mmp(),S.mp+dt*(1.2+b('focus')*.3));
 const[f,r]=wish(),l=hypot(f,r);let go=0;
 if(pl.roll>=0){if(b('trail')&&!fires.some(f=>!f.foe&&hypot(f.x-pl.x,f.y-pl.y)<.45))fires.push({x:pl.x,y:pl.y,l:2.2,d:5+S.lvl,t:.05});pl.roll+=dt/.36;step(pl,cos(pl.ra)*7*dt,sin(pl.ra)*7*dt,.2);if(pl.roll>=1)pl.roll=-1}
 else if(l>.15){const sp=3.5*(1+.08*b('swift'))*min(1,l)*(pl.swing>=0?.45:1);step(pl,r/l*sp*dt,f/l*sp*dt,.2);go=min(1,l);pl.walk+=dt*11*go;if(pl.swing<0&&pl.cast<=0)pl.a=Math.atan2(f,r)}
 pl.mv=lerp(pl.mv,go,1-Math.exp(-dt*12));
 if(pl.swing>=0){pl.swing+=dt*(1+.12*b('quick'))/((pl.combo===2?.42:.32)*WEAPON[S.weapon].t);if(!pl.struck&&pl.swing>.3){pl.struck=1;strike()}if(pl.swing>=1){pl.swing=-1;pl.comboT=.45}}
 for(const it of items){it.t+=dt;const dx=pl.x-it.x,dy=pl.y-it.y,d=hypot(dx,dy);it.vh-=9*dt;it.h+=it.vh*dt;if(it.h<.16){it.h=.16;it.vh*=-.4;it.vx*=.5;it.vy*=.5}if(it.t>.45&&d<2){const q=dt*7/d;it.x+=dx*q;it.y+=dy*q}else{if(!isWall(at(it.x+it.vx*dt,it.y+it.vy*dt))){it.x+=it.vx*dt;it.y+=it.vy*dt}}
  if(it.t>.35&&d<.4){it.got=1;world.remove(it.o);if(it.k==='coin'){S.gold+=it.v;SFX.coin()}else if(it.k==='potion'){S.pot++;SFX.relic();say('You pick up a potion.')}else{heal(it.v);snd(500,800,.15,'sine',.07)}}}items=items.filter(i=>!i.got);
 /* patches of flame hurt whoever they were not made for */
 for(const f of fires){f.l-=dt;f.t-=dt;if(random()<dt*26)bits.push({x:f.x+(random()-.5)*.7,z:f.y+(random()-.5)*.7,h:.08,vx:0,vz:0,vh:.9+random(),l:.45,s:.06,c:C.fire,g:0});if(f.t<=0){f.t=.4;if(f.foe){if(pl.roll<0&&hypot(pl.x-f.x,pl.y-f.y)<.55)hurtMe(f.d,'Fire')}else for(const m of mobs.slice())if(hypot(m.x-f.x,m.y-f.y)<.65)chip(m,f.d)}}fires=fires.filter(f=>f.l>0);
 for(const m of mobs.slice()){if(mode!=='play')break;if(m.gone)continue;const F=m.f,dx=pl.x-m.x,dy=pl.y-m.y,d=hypot(dx,dy)||.01;m.hurt-=dt;m.cd-=dt;let mv=0;if(m.swing>=0){m.swing+=dt/.4;if(m.swing>=1)m.swing=-1}
  if(m.burn>0){m.burn-=dt;m.bt-=dt;if(random()<dt*14)bits.push({x:m.x+(random()-.5)*.4,z:m.y+(random()-.5)*.4,h:.5,vx:0,vz:0,vh:1,l:.4,s:.05,c:C.fire,g:0});if(m.bt<=0){m.bt=.5;chip(m,2+S.lvl*.6+(m.boss?2:0));if(m.gone)continue}}
  const sl=m.slow>0?(m.slow-=dt,.5):1;
  if(abs(m.kx)+abs(m.ky)>.05){step(m,m.kx*dt,m.ky*dt,.22);const q=Math.exp(-dt*9);m.kx*=q;m.ky*=q}
  if(m.stun>0){m.stun-=dt;m.mv*=.8;continue}
  if(!m.on){m.walk+=dt*3;if(d<(m.boss?6.5:5.4)&&los(m.x,m.y,pl.x,pl.y)){m.on=1;float(m.x,m.y,1.6,'!','ouch');if(m.k==='X')say('"Another candle to snuff out," says the Hollow King.');else if(m.k==='K')say('"My stair! My shiny!" shrieks Grub.');else if(m.k==='W')say('The bone warden lifts its blade without a sound.')}continue}
  if(d>12&&!m.boss){m.on=0;m.wind=0;m.st='idle';continue}
  const see=los(m.x,m.y,pl.x,pl.y);m.ya=Math.atan2(dy,dx);
  if(m.k==='n'&&see&&(m.sum-=dt)<=0&&m.st!=='wind'){m.sum=6;if(mobs.filter(e=>e.by===m).length<3){summon('k',m);SFX.fire();m.swing=0}}
  if(m.st==='wind'){m.tm-=dt*sl;m.wind=clamp(1-m.tm/F.wu,.01,1);m.mv*=.8;if(m.tm<=0){m.st='idle';m.wind=0;m.swing=0;m.cd=F.cd;
    if(m.k==='e'){blast(m);continue}
    const ring=m.k==='W'&&m.called&&(m.far||d<F.re+.6);
    if(F.ranged||m.far||ring){const n=ring?8:m.k==='X'?(m.called?5:3):1;for(let i=0;i<n;i++){const o=ring?i*PI/4+.2:(i-(n-1)/2)*.3;bolts.push(shot(m.x+cos(m.ya+o)*.4,m.y+sin(m.ya+o)*.4,m.ya+o,{foe:1,l:3,d:F.d*(m.boss?.6:1),n:F.n}))}SFX.fire()}
    if(!F.ranged&&!m.far){if(d<F.re+.25&&see)hurtMe(F.d,F.n,m.ya,m);SFX.swing();if(m.boss||F.z>1.3){shake=max(shake,.3);puff(m.x+cos(m.ya)*.8,m.y+sin(m.ya)*.8,.1,[140,120,100],14)}}m.far=0}continue}
  if(d<F.re&&see&&m.cd<=0){m.st='wind';m.tm=F.wu;continue}
  if((m.k==='X'||m.k==='W'&&m.called)&&d>3&&d<8&&see&&m.cd<-.8){m.st='wind';m.tm=F.wu;m.far=1;continue}
  const stop=F.ranged?F.stop:F.re*.75;if(d>stop||!see){/* a foe that gets nowhere walks sideways for a moment, so pillars and stairs do not hold it */
   m.side=max(0,(m.side||0)-dt);const w=m.side>0?m.way:m.k==='b'?sin(time*3.2+m.x)*.9:0,q=F.sp*sl*dt/d,x=m.x,y=m.y;m.walk+=dt*(m.k==='w'?15:10);step(m,(dx*cos(w)-dy*sin(w))*q,(dx*sin(w)+dy*cos(w))*q,.22);mv=1;if(hypot(m.x-x,m.y-y)<F.sp*sl*dt*.3&&(m.jam=(m.jam||0)+dt)>.25){m.jam=0;m.side=.7;m.way=random()<.5?1.5:-1.5}}
  else if(F.ranged&&d<stop*.55&&m.cd>.3){const q=-F.sp*.7*sl*dt/d;step(m,dx*q,dy*q,.22);m.walk-=dt*8;mv=.7}
  m.mv=lerp(m.mv,mv,1-Math.exp(-dt*10));for(const o of mobs)if(o!==m){const a=m.x-o.x,b=m.y-o.y,h=hypot(a,b);if(h<.75&&h>.01)step(m,a/h*dt*1.5,b/h*dt*1.5,.22)}}
 for(const b of bolts){b.l-=dt;const v=b.foe?4.6:9;b.x+=cos(b.a)*v*dt;b.y+=sin(b.a)*v*dt;const c=at(b.x,b.y);if(isWall(c)&&c!=='V')b.l=0;
  else if(b.foe){if(mode==='play'&&hypot(b.x-pl.x,b.y-pl.y)<.34&&pl.roll<0){b.l=0;hurtMe(b.d,b.n,b.a)}}else{for(const m of mobs.slice())if(!b.hit?.has(m)&&hypot(b.x-m.x,b.y-m.y)<.3+m.f.sz*m.f.z){b.hit?.add(m);if(!S.b.pierce)b.l=0;damage(m,b.d,b.a,4);break}for(const e of ents)if(e.k==='u'&&hypot(b.x-e.x,b.y-e.y)<.35){b.l=0;smash(e);break}}
  if(random()<.7)bits.push({x:b.x,z:b.y,h:.6,vx:(random()-.5)*.6,vz:(random()-.5)*.6,vh:.4,l:.35,s:.06,c:b.foe?C.ghost:C.fire,g:0});
  if(b.l<=0){puff(b.x,b.y,.6,b.foe?C.ghost:C.fire,18);world.remove(b.o);lights.splice(lights.indexOf(b.src),1)}else{b.src.x=b.x;b.src.z=b.y}}bolts=bolts.filter(b=>b.l>0);
 if(mode==='play'){const t=target(),h=t?(touch?'':'E: ')+HINT[t.k]:'';$('hint').hidden=!h;if(h&&$('hint').textContent!==h)$('hint').textContent=h;if(touch){$('p-use').hidden=!h;if(h&&$('p-use').textContent!==h)$('p-use').textContent=h}}
 miniT-=dt;if(miniT<0){miniT=.2;minimap();if(touch){const s=document.body.style;s.setProperty('--map',($('mini').hidden?2:$('mini').offsetHeight+8)+'px');s.setProperty('--log',$('hud').offsetHeight+16+'px')}}hud()}

/* ---------- putting the simulation on screen ---------- */
let bitMesh,arc;
const INK={name:[255,235,175],bar:[255,95,95],warn:[255,255,95],hit:[255,255,215],ouch:[255,95,95],heal:[135,255,135],goal:[255,135,95],frame:[135,135,135],text:[215,215,215],dim:[95,135,135]};
const tag=(x,y,s,c)=>print(x-s.length/2,y,s,INK[c]);
/* the walking stick: a ring of characters, faint until a thumb is on it */
function drawStick(){const X=R.d/R.ucw,Y=R.d/R.uch,b=R.el,on=!!stick,cx=on?stick.x-b.left:78,cy=on?stick.y-b.top:b.height-84,k=on?INK.name:INK.text;for(let i=0;i<28;i++){const a=i/28*PI*2;put1(floor((cx+cos(a)*STICK)*X),floor((cy+sin(a)*STICK)*Y),on?111:46,k)}
 if(on){const l=hypot(stick.dx,stick.dy)?STICK*.8:0,a=Math.atan2(stick.dy,stick.dx);print(floor((cx+cos(a)*l)*X)-1,floor((cy+sin(a)*l)*Y),'(@)',INK.goal)}else print(floor(cx*X)-1,floor(cy*Y),'move',k)}
function panels(){if(touch&&mode==='play')drawStick()}
const ringGeo=new THREE.CircleGeometry(1,28);ringGeo.rotateX(-PI/2);const edgeGeo=new THREE.RingGeometry(.9,1,36);edgeGeo.rotateX(-PI/2);
function sync(dt){const title=mode==='title',crypt=!!M.ceil;
 if(title){const s=calm?.5:time*.09;R.fx=12+sin(s)*1.6;R.fz=10.4+cos(s*.8)*.7}
 else{const k=1-Math.exp(-dt*7),la=.55;R.fx=lerp(R.fx,pl.x+cos(pl.a)*la,k);R.fz=lerp(R.fz,pl.y-.35+sin(pl.a)*la,k);if(shake>0&&!calm){R.fx+=(random()-.5)*shake*.14;R.fz+=(random()-.5)*shake*.14}}
 if(ui)uiClear();frameView();U.uPl.value.set(title?-99:pl.x,.6,title?-99:pl.y);
 daylight(tod,R.fx,R.fz,crypt?(M.look==='throne'?{moon:.28,sky:[.2,.13,.24],ground:[.07,.04,.07]}:{moon:.26,sky:[.13,.19,.27],ground:[.05,.06,.08]}):null);mPost.uniforms.expo.value=crypt?1.7:lerp(.84,1.45,U.uNight.value);
 if(S){const id='hero'+S.weapon+S.armour;if(!hero||hero.id!==id){if(hero)hero.root.parent?.remove(hero.root);hero=human('hero',S);hero.id=id;world.add(hero.root)}hero.root.visible=!title;
  pl.vis=turnTo(pl.vis,pl.a,1-Math.exp(-dt*18));hero.root.position.set(pl.x,gh(pl.x,pl.y),pl.y);hero.root.rotation.y=PI/2-pl.vis;const h=pl.hurt>0?.9:0;hero.mat.emissive.setRGB(h,h*.25,h*.2);
  pose(hero,{t:time,mv:pl.mv,walk:pl.walk,wind:0,swing:pl.swing,dir:pl.combo===1?-1:1,cast:pl.cast,roll:pl.roll})}
 lantern.color.setRGB(1,.74,.46);const li=title?0:crypt?3.3:U.uNight.value*2.2;lantern.intensity=li;lantern.distance=crypt?8.5:6.5;lantern.position.set(pl.x+cos(pl.vis)*.3,1.15,pl.y+sin(pl.vis)*.3);lantern.shadow.autoUpdate=li>.05;
 for(const e of ents){if(e.act){const d=hypot(pl.x-e.x,pl.y-e.y);e.vis=turnTo(e.vis??PI/2,!title&&d<3.2?Math.atan2(pl.y-e.y,pl.x-e.x):PI/2,1-Math.exp(-dt*5));e.act.root.rotation.y=PI/2-e.vis;pose(e.act,{t:time+e.x,mv:0,walk:0,wind:0,swing:-1,cast:0,roll:-1})}
  if(e.lid)e.lid.rotation.x=lerp(e.lid.rotation.x,S&&S.open[e.id]?-1.9:0,.15);if(e.em?.visible){e.em.position.y=.98+sin(time*2)*.05;e.em.rotation.y=time}}
 for(const m of mobs.concat(dying)){const o=m.act.root;m.vis=turnTo(m.vis??m.yaw,m.on?m.ya??m.yaw:m.yaw,1-Math.exp(-dt*10));o.position.set(m.x,gh(m.x,m.y),m.y);o.rotation.set(0,PI/2-m.vis,0);const h=m.hurt>0?1:0,w=m.wind>0?m.wind*.22:0;const T=m.el?ELITE[m.el].c:[0,0,0],k=.35+.2*sin(time*4+m.x),ic=m.slow>0?.3:0;m.act.mat.emissive.setRGB(h*.9+w+T[0]*k,h*.85+w*.2+T[1]*k+ic*.6,h*.75+T[2]*k+ic);o.scale.setScalar(m.f.z);
  pose(m.act,{t:time+m.x*3,mv:m.mv,walk:m.walk,wind:m.wind,swing:m.swing,chop:1,cast:0,roll:-1});if(m.die!==undefined){const q=min(1,m.die*1.6);o.rotation.x=-q*q*1.5;o.position.y+=.05-max(0,m.die-.6)*1.2;o.scale.setScalar(m.f.z*(1-max(0,m.die-.6)*1.2))}
  if(m.wind>0&&!m.f.ranged){if(!m.tele){m.tele=new THREE.Group();m.tele.add(new THREE.Mesh(edgeGeo,inkMat(30,[1.6,.2,.12])),new THREE.Mesh(ringGeo,inkMat(25,[1.4,.14,.08])));world.add(m.tele)}m.tele.visible=true;m.tele.position.set(m.x,.05,m.y);m.tele.scale.setScalar(m.f.re+.2);m.tele.children[1].scale.setScalar(.15+.8*m.wind)}else if(m.tele)m.tele.visible=false}
 for(const b of bolts){b.o.position.set(b.x,.62,b.y);b.o.rotation.set(time*9,time*7,0)}for(const i of items){i.o.position.set(i.x,i.h,i.y);i.o.rotation.y=time*4+i.x*9}
 for(const f of flames){if(f.chim){if(random()<dt*2.2&&U.uNight.value>-1)bits.push({x:f.x,z:f.z,h:f.h,vx:.18,vz:-.05,vh:.45,l:2.2,s:.13,c:C.smoke,g:-.02,dull:1});continue}const q=sin(time*9+f.x*7)*.12+sin(time*17+f.z*5)*.08;f.o.scale.set(f.s*(1-q*.4),f.s*(1+q),f.s*(1-q*.4));f.o.rotation.y=time*1.5+f.x;if(random()<dt*3*f.s)bits.push({x:f.x+(random()-.5)*.15,z:f.z,h:f.h+.35*f.s,vx:(random()-.5)*.3,vz:(random()-.5)*.2,vh:1+random(),l:.7,s:.035,c:C.fire,g:0})}
 let n=0;const add=(x,h,z,s,c,k)=>{if(n>=600)return;o3.position.set(x,h,z);o3.rotation.set(x*5,time*3+z*3,0);o3.scale.setScalar(s);o3.updateMatrix();bitMesh.setMatrixAt(n,o3.matrix);col.setRGB((c[0]/255)**2.2*k,(c[1]/255)**2.2*k,(c[2]/255)**2.2*k);bitMesh.setColorAt(n++,col)};
 for(const b of bits)add(b.x,b.h,b.z,b.s*(b.dull?1.5-b.l*.4:min(1,b.l*4)),b.c,b.dull?.35:1.2);
 if(!crypt&&U.uNight.value>.3)for(let i=0;i<30;i++){const on=max(0,sin(time*1.6+i*2.4))*U.uNight.value;if(on<.15)continue;const x=R.fx+((hash(i,1)*18+sin(time*.3+i)*1.2-R.fx)%18+18)%18-9,z=R.fz+((hash(i,2)*14+cos(time*.23+i)-R.fz)%14+14)%14-7;add(x,.5+hash(i,3)*.8+sin(time+i)*.15,z,.055,[190,255,90],on*1.6)}
 bitMesh.count=n;bitMesh.instanceMatrix.needsUpdate=true;if(bitMesh.instanceColor)bitMesh.instanceColor.needsUpdate=true;
 const sw=pl.swing>=.12&&pl.swing<.85;arc.visible=sw&&!title;if(sw){const q=(pl.swing-.12)/.73,big=pl.combo===2?1.2:1,d=pl.combo===1?-1:1;arc.position.set(pl.x,.62,pl.y);arc.rotation.y=-pl.a-d*(1.1-q*1.7);const k=big*WEAPON[S.weapon].r/1.42*(b('reach')?1.25:1),nar=S.weapon===2?.42:1;if(nar<1)arc.rotation.y=-pl.a;arc.scale.set(k,1,k*d*nar);arc.visible=q<.8&&!title}
 assignLights(lights,title?R.fx:pl.x,title?R.fz:pl.y,dt,time);
 if(title)return;
 for(const e of ents)if(e.npc&&hypot(e.x-pl.x,e.y-pl.y)<5){const[x,y]=toUi(e.x,2,e.y);tag(x,y,NAME[e.k],'name')}
 for(const m of mobs)if(m.on||m.hp<m.f.hp){const[x,y]=toUi(m.x,1.45*({K:1.4,W:1.4,X:1.75}[m.k]||m.f.z)+.3,m.y),q=clamp(Math.ceil(m.hp/m.f.hp*8),0,8);tag(x,y,'['+'='.repeat(q)+' '.repeat(8-q)+']',m.wind>0?'warn':'bar');if(m.el||m.boss)tag(x,y-1,m.f.n,'goal')}
 for(const f of floats){const[x,y]=toUi(f.x,f.h,f.y);tag(x,y,f.s,f.c)}
 const g=goalPos();if(g&&!mobs.some(m=>m.on&&m.x===g[0]&&m.y===g[1])){const[x,y]=toUi(g[0],2.5,g[1]),w=R.uc,h=R.ur,cx=clamp(x,3,w-4),cy=clamp(y,2,h-3);if(cx!==x||cy!==y){const a=(Math.atan2((y-h/2)*1.6,x-w/2)/(PI/4)+8.5|0)%8;tag(cx,cy,'('+['>','\\','v','/','<','\\','^','/'][a]+')','goal')}else if(hypot(g[0]-pl.x,g[1]-pl.y)>1.8){tag(x,y-1+(sin(time*5)>0?1:0),'\\/','goal')}}
 panels()}
/* torch shadows are costly in the forest, so each frame refreshes one torch and the three take turns */
let last=0,saveT=0,slow=0,turn=0,odd=false;
function frame(n){const raw=(n-last)/1000||0,dt=min(.05,raw);last=n;update(dt);sync(dt);turn=(turn+1)%3;[lantern,pools[0].l,pools[1].l].forEach((l,i)=>{if(i!==turn)l.shadow.autoUpdate=false});if(touch){odd=!odd;sun.shadow.autoUpdate=odd}draw();if(n-saveT>8000){saveT=n;save()}
 /* on a slow machine, give up torch shadows, then fine characters, rather than stutter */
 if(raw>(touch?.037:.045)&&raw<.4)slow++;else slow=max(0,slow-.5);if(slow>90&&(opt.shadows||opt.size<2)){slow=0;if(opt.shadows){opt.shadows=false;say('Torch shadows turned off to keep the game smooth.')}else{opt.size=2;say('Larger characters now, to keep the game smooth.')}applyOpt()}requestAnimationFrame(frame)}
function begin(s){if(s){S=Object.assign(fresh(),s);tod=S.tod??.69}$('title').hidden=true;$('mini').hidden=false;$('pad').hidden=false;if(!s)home();else{Object.assign(pl,{swing:-1,roll:-1,cast:0,hurt:0,inv:0});load(S.fl);if(!blocked(S.x,S.y,.2)){pl.x=S.x;pl.y=S.y;pl.a=S.a;R.fx=S.x;R.fz=S.y}}mode='play';hud();applyOpt();save();
 if(s){if(S.due.length)offer()}else if(!meta.runs)talk('Dusk in Emberwick','The hearth is cold. Nine floors below the village, the Hollow King sits with its ember, and the ways down are never the same twice.\n\n'+HELP(),[['Begin']])}
function boot(){try{initGfx(cv)}catch{$('title').querySelector('p').textContent='This game needs WebGL 2, which this browser or device has turned off.';$('b-new').hidden=true;return}
 MAT={cut:makeMat({cut:1,fixed:1}),fixed:makeMat({fixed:1}),floor:makeMat({fixed:1}),ground:makeMat({ground:1}),plain:makeMat(),water:makeMat({water:1})};
 bitMesh=new THREE.InstancedMesh(geo('bit',()=>[p('box',[1,1,1],0xffffff,[0,0,0],[0,0,0],{e:1,g:29})]),makeMat(),600);bitMesh.setColorAt(0,col.setRGB(1,1,1));bitMesh.castShadow=false;bitMesh.frustumCulled=false;bitMesh.count=0;scene.add(bitMesh);
 const ag=new THREE.RingGeometry(1.12,1.46,28,1,-.95,1.9);ag.rotateX(-PI/2);arc=new THREE.Mesh(ag,inkMat(26,[1.6,1.8,2]));arc.visible=false;scene.add(arc);
 load(0);hud();applyOpt();const ro=new ResizeObserver(()=>resizeGfx($('view')));ro.observe($('view'));Promise.all([document.fonts?.load('700 14px "JetBrains Mono"'),document.fonts?.load('40px "Jacquard 24"')]).then(()=>{resizeGfx($('view'))}).catch(()=>{});
 const stored=store.get('emberwick-run');if(stored){$('b-cont').hidden=false;$('b-cont').textContent=`Continue: floor ${stored.fl}, level ${stored.lvl}`}$('b-cont').onclick=()=>begin(stored);
 $('b-new').onclick=e=>{if(stored&&!e.target.dataset.sure){e.target.dataset.sure=1;e.target.textContent='Give up that run and start over';return}begin(null)};
 window.emberwick={get S(){return S},get mobs(){return mobs},get ents(){return ents},get mode(){return mode},get M(){return M},get bolts(){return bolts},get fires(){return fires},meta,mhp,descend,home,hurtMe,damage,summon,offer,gainRelic,wdmg,atk,RELIC,WEAPON,get tod(){return tod},set tod(v){tod=v},pl,R,update,sync,load,use,attack,fire,roll,blocked,at,begin,target,mouse,frameText};
 requestAnimationFrame(frame)}
boot();
}
