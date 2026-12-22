/* Emberwick floors. Every run has a seed, and makeFloor(n, seed) always builds the same floor from it,
   so a run can be left and picked up again.
   t tree wall  # rock or stone wall  . ground  , path  ~ water  H d house  M G mausoleum  U V stairs
   @ start  c relic chest  C supply chest  p pedlar  R blood shrine  m mooncap  A ember pedestal
   T Y trees  L l lamps  o barrel  r gravestone  S sign  F hearth  E B h villagers
   Monsters: s w g a b e k z v n, bosses K W X (see FOE in game.js). */
const FLOORS=9;
const BIOME=[
 {name:'The wildwood',look:'wood',ceil:0,foes:[['s',1,1],['b',1,1],['w',1.6,1],['g',2,1],['a',2,2],['e',2,2]],boss:'K'},
 {name:'The old crypt',look:'crypt',ceil:1.4,foes:[['b',1.2,1],['k',3,1],['z',3,1],['e',2.2,1],['v',3.4,2]],boss:'W'},
 {name:'The hollow hall',look:'throne',ceil:1.9,foes:[['b',1.5,1],['k',3,1],['v',3.4,1],['z',3,1],['n',4.6,1],['e',2.4,1]],boss:'X'}];
const HUB={name:'Emberwick',look:'wood',ceil:0,rows:`
tttttttttttttttttttttttttt
tttttttttttttttttttttttttt
tttttttttttt.tttttttttttt
ttttttttT.L.V.L.Tttttttttt
tttttt.....,,,....Tttttttt
ttt~~~....,,,,......tttttt
tt~~~~~HHH.,,,HHH....ttttt
tt~~~~.HHH.,,,HHH.o..ttttt
tt~~~..HdH.,,,HdH....ttttt
ttT.....E,,,,,,B..L..Ttttt
tt..,,,,,,,,,,,,,,....tttt
tt.L,,..,,,F,,,.,,,..ttttt
ttt..,,,,,,,,,,,,,..Yttttt
ttt..HHH.,,,,,....o.tttttt
tt...HHH..,@,..S....tttttt
tttT.HdH..,,,...r..ttttttt
tttt...h..,,,..T..tttttttt
tttttt....,,,...tttttttttt
tttttttttt...ttttttttttttt
tttttttttttttttttttttttttt
tttttttttttttttttttttttttt`.trim().split('\n').map(r=>r.padEnd(26,'t'))};
const THRONE=`
########################
##########U#############
#########.@.############
#########l..############
#c..#####...#####...C###
#...................####
#...#####...#####.p.####
#########.m,############
###########,############
######.....,.....#######
#####......,......######
#####..#...,...#..######
#####l.....,.....l######
#####..#...,...#..######
#####......,......######
#####..#...X...#..######
#####l.....,.....l######
######.....A.....#######
#########l...l##########
########################`.trim().split('\n');

const rng=s=>()=>{s=s+0x6D2B79F5|0;let t=Math.imul(s^s>>>15,1|s);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const BLOCKS='TYLloruRcCpAEBhFS';
function makeFloor(n,seed){const B=BIOME[(n-1)/3|0],head={name:B.name,look:B.look,ceil:B.ceil,boss:n%3?0:B.boss};
 if(n===FLOORS)return{...head,rows:THRONE,elites:{}};
 for(let i=0;i<3000;i++){const f=(n%3?rooms:arena)(n,B,rng((seed^Math.imul(n,0x9E3779B1))+i*7717|0));if(f&&sound(f.rows))return{...head,...f,tries:i+1}}
 throw Error('no floor for '+n+' '+seed)}
/* can the player walk from the start to everything that matters? */
function sound(rows){const H=rows.length,W=rows[0].length,open=(x,y)=>!('#t~HdMGUV'+BLOCKS).includes(rows[y]?.[x]??'#');let q=[];rows.forEach((r,y)=>{const x=r.indexOf('@');if(x>=0)q=[[x,y]]});if(!q.length)return false;const seen=new Set([q[0][1]*W+q[0][0]]);
 while(q.length){const[x,y]=q.pop();for(const[a,b]of[[1,0],[-1,0],[0,1],[0,-1]]){const k=(y+b)*W+x+a;if(!seen.has(k)&&open(x+a,y+b)){seen.add(k);q.push([x+a,y+b])}}}
 for(let y=0;y<H;y++)for(let x=0;x<W;x++){const c=rows[y][x];if('swgabekzvnKWXm'.includes(c)&&!seen.has(y*W+x))return false;if('cCpRAVG'.includes(c)&&![[1,0],[-1,0],[0,1],[0,-1]].some(([a,b])=>seen.has((y+b)*W+x+a)))return false}return true}

function canvas(W,H,r,wood){const g=Array.from({length:H},()=>Array(W).fill(wood?'t':'#')),ri=(a,b)=>a+Math.floor(r()*(b-a+1)),pick=l=>l[Math.floor(r()*l.length)];
 const set=(x,y,c)=>{if(x>1&&y>1&&x<W-2&&y<H-2)g[y][x]=c},dig=(x,y,c='.')=>{if(x>1&&y>1&&x<W-2&&y<H-2&&(c===','||'#t'.includes(g[y][x])))g[y][x]=c};
 function room(R){const a=R.w/2,b=R.h/2,ph=r()*6;for(let y=0;y<R.h;y++)for(let x=0;x<R.w;x++){const u=(x+.5-a)/a,v=(y+.5-b)/b;if(!wood||u*u+v*v<1.12+.2*Math.sin(Math.atan2(v,u)*3+ph))dig(R.x+x,R.y+y)}}
 /* corridors are two wide; road marks the way from the start to the exit */
 function path(a,b,road){let x=a.cx,y=a.cy;const flip=r()<.5;while(x!==b.cx||y!==b.cy){for(const[i,j]of[[0,0],[1,0],[0,1],[1,1]])dig(x+i,y+j);if(road)dig(x,y,',');const dx=b.cx-x,dy=b.cy-y;let h=dx&&(!dy||(wood?r()<Math.abs(dx)/(Math.abs(dx)+Math.abs(dy)):flip));if(h)x+=Math.sign(dx);else y+=Math.sign(dy)}if(road)dig(x,y,',')}
 const spot=(R,ok=()=>1)=>{for(let i=0;i<60;i++){const x=ri(R.x,R.x+R.w-1),y=ri(R.y,R.y+R.h-1);if(g[y][x]==='.'&&!(x===R.cx&&y===R.cy)&&ok(x,y))return[x,y]}return null};
 const near=(x,y,s)=>{let n=0;for(let j=-1;j<2;j++)for(let i=-1;i<2;i++)n+=s.includes(g[y+j]?.[x+i]??'#');return n};
 const drop=(R,c,ok)=>{const s=spot(R,ok);if(s)g[s[1]][s[0]]=c;return s};
 return{g,r,ri,pick,set,dig,room,path,spot,near,drop}}
const mk=(x,y,w,h)=>({x,y,w,h,cx:x+(w>>1),cy:y+(h>>1),to:[]});

function dress(k,R,wood,role){const{g,r,ri,drop,near}=k,open=(x,y)=>near(x,y,'#t')===0,edge=(x,y)=>near(x,y,'#t')>1&&near(x,y,',')===0;
 if(wood){if(r()<.35&&role!=='shop'){const s=k.spot(R,open);if(s)for(const[i,j]of[[0,0],[1,0],[0,1],[1,1],[-1,0],[2,1]])if(g[s[1]+j]?.[s[0]+i]==='.')g[s[1]+j][s[0]+i]='~'}
  for(let i=ri(1,3);i--;)drop(R,r()<.6?'T':'Y',edge);if(r()<.3)drop(R,r()<.5?'r':'o',edge);if(r()<.55)drop(R,'L',(x,y)=>near(x,y,',')>0&&near(x,y,'#t')<4)}
 else{if(R.w>=8&&R.h>=6&&r()<.7)for(const[x,y]of[[R.x+2,R.y+2],[R.x+R.w-3,R.y+2],[R.x+2,R.y+R.h-3],[R.x+R.w-3,R.y+R.h-3]])if(near(x,y,'.')===9)g[y][x]='#';
  for(let i=ri(1,2);i--;)drop(R,'l',(x,y)=>near(x,y,'#')>3&&near(x,y,',')===0);if(r()<.3)drop(R,'o',edge)}}

function rooms(n,B,r){const wood=B.look==='wood',W=46,H=34,k=canvas(W,H,r,wood),{g,ri}=k,want=7+(n-1)%3+(n>3?1:0),L=[];
 for(let i=0;i<400&&L.length<want;i++){const w=ri(wood?8:6,wood?12:10),h=ri(wood?7:5,wood?9:8),R=mk(ri(2,W-3-w),ri(3,H-3-h),w,h);if(L.every(o=>R.x>o.x+o.w+1||o.x>R.x+R.w+1||R.y>o.y+o.h+2||o.y>R.y+R.h+2))L.push(R)}
 if(L.length<want-1)return null;
 const D=(a,b)=>Math.abs(a.cx-b.cx)+Math.abs(a.cy-b.cy),E=[],inn=[L[0]],join=(a,b)=>{a.to.push(b);b.to.push(a);E.push([a,b])};
 while(inn.length<L.length){let bd=1e9,p;for(const a of inn)for(const b of L)if(!inn.includes(b)&&D(a,b)<bd){bd=D(a,b);p=[a,b]}join(...p);inn.push(p[1])}
 /* the exit is as many rooms from the start as possible; then a loop or two so there is a choice of route */
 const far=s=>{const d=new Map([[s,0]]),from=new Map(),q=[s];while(q.length){const a=q.shift();for(const b of a.to)if(!d.has(b)){d.set(b,d.get(a)+1);from.set(b,a);q.push(b)}}const e=[...d].sort((a,b)=>b[1]-a[1]||D(s,b[0])-D(s,a[0]))[0][0];return{e,from}};
 const start=far(L[0]).e,{e:exit,from}=far(start),road=new Set();for(let a=exit;from.get(a);a=from.get(a)){road.add(a).add(from.get(a))}
 const ends=L.filter(a=>a.to.length===1&&a!==start&&a!==exit),rest=L.filter(a=>a.to.length>1&&a!==start&&a!==exit);
 let loops=2;for(const a of L)for(const b of L)if(loops&&a!==b&&!a.to.includes(b)&&D(a,b)<20&&r()<.12){join(a,b);loops--}
 for(const R of L)k.room(R);for(const[a,b]of E)k.path(a,b,B.look!=='crypt'&&(from.get(a)===b||from.get(b)===a)&&road.has(a)&&road.has(b));
 g[exit.cy][exit.cx]='V';if(g[start.y-1][start.cx]==='#'&&!wood)g[start.y-1][start.cx]='U';g[start.cy][start.cx]='@';
 const order=ends.concat(rest),roles=['relic',...(n%3===2||r()<.5?['shop']:['supply']),...(r()<.6?['shrine']:['supply']),...(r()<.7?['cap']:[])],role=new Map();order.forEach((R,i)=>role.set(R,roles[i]));
 for(const R of L)dress(k,R,wood,role.get(R));
 const elites={},foes=B.foes.filter(f=>f[2]<=(n-1)%3+1),clear=(x,y)=>k.near(x,y,'#t~')===0;
 for(const R of L){if(R===start)continue;const ro=role.get(R),c={relic:'c',supply:'C',shop:'p',shrine:'R',cap:'m'}[ro];if(c&&!k.drop(R,c,clear)&&!k.drop(R,c))return null;if(ro==='shop')continue;
  let left=(3+n*.75+(n>6?2.5:0))*(.8+r()*.5)*(ro==='shrine'||ro==='cap'?.6:1),m=0,el=ro==='relic'||r()<.04+n*.012;
  while(left>=1&&m<(n>6?6:5)){const f=k.pick(foes.filter(f=>f[1]<=left+.5));if(!f)break;const s=k.drop(R,f[0],(x,y)=>Math.abs(x-start.cx)+Math.abs(y-start.cy)>6);if(!s)break;if(el&&!'be'.includes(f[0])){elites[s[0]+'_'+s[1]]=k.pick(['swift','giant','burning','vampiric']);el=false;left-=1}left-=f[1];m++}}
 if(wood)for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(g[y][x]==='t'&&r()<.09)g[y][x]='#';
 return{rows:g.map(a=>a.join('')),elites}}

/* boss floors: a landing, a quiet room to get ready in, then the arena with the way on behind it */
function arena(n,B,r){const wood=B.look==='wood',W=31,H=38,k=canvas(W,H,r,wood),{g,ri}=k,s=mk(12,30,7,5),q=mk(wood?9:10,22,wood?13:11,wood?6:5),a=mk(6,6,19,12);
 for(const R of[s,q,a])k.room(R);k.path(s,q,1);k.path(q,a,1);g[s.cy][s.cx]='@';
 if(wood){for(let y=3;y<8;y++)for(let x=11;x<20;x++)k.dig(x,y);const x=15,y=5;for(const[i,j,c]of[[-1,-1,'M'],[0,-1,'M'],[1,-1,'M'],[-1,0,'M'],[0,0,'G'],[1,0,'M']])g[y+j][x+i]=c;for(let j=6;j<12;j++)g[j][x]=','}
 else{g[7][15]='V';for(const x of[9,21])for(const y of[8,12,15])g[y][x]='#';for(const[x,y]of[[7,7],[23,7],[7,16],[23,16]])g[y][x]='l'}
 g[11][15]=B.boss;g[24][q.x+2]='p';g[24][q.x+q.w-3]='m';if(wood)for(const[x,y]of[[9,8],[21,8],[9,14],[21,14]])if(g[y][x]==='.')g[y][x]='L';
 dress(k,s,wood,'shop');if(wood)for(let y=0;y<H;y++)for(let x=0;x<W;x++)if(g[y][x]==='t'&&r()<.09)g[y][x]='#';
 return{rows:g.map(a=>a.join('')),elites:{}}}
if(typeof module!=='undefined')module.exports={makeFloor,sound,HUB,THRONE};
