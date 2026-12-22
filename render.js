/* Emberwick renderer. The world is real 3D geometry with sun, torches, shadows, contact shading and
   procedural textures. For every character cell the renderer finds the surface that is there and picks
   a character for it from that material's own scale: more light means a denser character, silhouettes
   become outline strokes, and cracks and carvings become lines. The characters are then printed over
   the lit scene like ink; R.solid sets the balance between the two. */
const PITCH=.86, SP=Math.sin(PITCH), CP=Math.cos(PITCH), SX=4, SY=6, LUM='vec3(.3,.59,.11)';
const clamp=(v,a,b)=>v<a?a:v>b?b:v, lerp=(a,b,t)=>a+(b-a)*t, smooth=(a,b,v)=>{v=clamp((v-a)/(b-a),0,1);return v*v*(3-2*v)};
const hash=(x,y)=>{let h=Math.imul(x|0,374761393)+Math.imul(y|0,668265263);h=Math.imul(h^h>>>13,1274126177);return((h^h>>>16)>>>0)/4294967296};
const vnoise=(x,y)=>{const i=Math.floor(x),j=Math.floor(y),f=x-i,g=y-j,u=f*f*(3-2*f),v=g*g*(3-2*g);return lerp(lerp(hash(i,j),hash(i+1,j),u),lerp(hash(i,j+1),hash(i+1,j+1),u),v)};
/* uniforms shared by every material */
const U={uT:{value:0},uPl:{value:new THREE.Vector3()},uV:{value:new THREE.Vector3(0,SP,CP)},uNight:{value:0},uEx:{value:1}};

/* Material characters. m: how a character is picked
     shade  sparse to dense with the light, matched to shape where there is detail
     line   a stroke in the direction of the line       tile   a repeating pattern      flicker  changes constantly      slash  follows the sword arc
   k brightness, o outline (0 none, 1 straight, 2 round), t outline sensitivity, w priority in a shared
   cell, j how much neighbouring characters vary, d how readily shape detail is drawn */
const CLASS={
 1:{n:'grass',s:'.,::;vvvvwwwwWWWWM##',j:.03,d:.9,o:0,k:.92,f:.88},
 2:{n:'path',s:'.::++oooo##%%%@@',j:.02,d:.9,o:0},
 3:{n:'forest floor',s:'.,::;;ttvvYYww##',j:.02,d:.9,o:0},
 4:{n:'water',s:'--~~~~==~~~SS',j:.02,d:.9,o:0},
 5:{n:'pine',s:'.:^^^^&&AA%%&&##',j:.02,d:.9,o:1,t:.6},
 6:{n:'leaves',s:'.:**oo&&%%88@@',j:.02,d:.9,o:2,t:.5},
 7:{n:'wood',s:'.::||||HHHH##',j:.02,d:.9,o:1},
 8:{n:'stone',s:'.:**oo##%%%%@@',j:.02,d:.9,o:2},
 9:{n:'plaster',s:'.:==%%%%%%@@@',j:.02,d:.9,o:1},
 10:{n:'shingles',s:'.::||||HHHHH###',j:.02,d:.9,o:1},
 11:{n:'brick',s:'.::==++####%%%',j:.02,d:.9,o:1},
 12:{n:'floor',s:'.::++oo**##%%%@@',j:.02,d:.9,o:0,k:1.1,f:1.1,c:1.05},
 13:{n:'cloth',s:'.::zzZZMMMM###',j:.02,d:.9,o:1,w:1.3},
 14:{n:'skin',s:'.:oo00@@@@',j:.02,d:.9,o:2,w:1.5},
 15:{n:'hair',s:'.:ssSS&&&$$',j:.02,d:.9,o:2,w:1.3},
 16:{n:'metal',s:'.:==iiIIHHHMM',j:.02,d:.9,o:1,w:1.5},
 17:{n:'bone',s:'.:ooZZ8888@@',j:.02,d:.9,o:2,w:1.4},
 18:{n:'fire',m:'flicker',s:"^*'({)}WA*",k:1.3,w:2.5},
 19:{n:'eyes',m:'tile',s:['o'],k:1.4,w:7},
 20:{n:'carpet',s:'.:xxxxXXXX##',j:.02,d:.9,o:0},
 21:{n:'flower',m:'tile',s:['*'],k:1.2,w:4},
 22:{n:'tall grass',s:',ivvVVWW',j:.02,d:.9,w:1.5},
 23:{n:'window',m:'tile',s:['#+'],k:1.2,o:1,w:1.4},
 24:{n:'wall top',s:'.::--==TTHH##',j:.02,d:.9,o:1},
 25:{n:'danger',m:'tile',s:['x   ','  x '],k:1.3},
 26:{n:'slash',m:'slash',s:'-/|\\',k:1.4,w:9},
 27:{n:'coin',m:'tile',s:['$'],k:1.4,w:9},
 28:{n:'heart',m:'tile',s:['v'],k:1.4,w:9},
 29:{n:'spark',m:'flicker',s:'.`+*',k:1.3,w:9},
 30:{n:'danger edge',m:'tile',s:['X'],k:1.4,w:4},
 31:{n:'mooncap',s:'.:nnmmMM@@',j:.02,d:.9,k:1.2,o:2,w:3},
 32:{n:'canvas',s:'.:--==NNZZ##',j:.02,d:.9,o:1},
 33:{n:'clay',s:'.:uuUU00@@',j:.02,d:.9,o:2,w:1.4},
 34:{n:'smoke',m:'flicker',s:'()o~ ',k:.8,w:1.4},
 35:{n:'slime',s:'.:ooOO00@@',j:.02,d:.9,o:2,w:1.3},
 36:{n:'ghost',s:'.:~~ssSS&&',j:.02,d:.9,o:2,w:1.3},
 37:{n:'fur',s:'.,;;//wwWWMM',j:.02,d:.9,o:1,w:1.3},
 /* seams, cracks and carvings inside a texture: drawn as strokes that follow the line */
 38:{n:'line',m:'line',s:'-',k:1.15,w:2.4}};
const MODES=['shade','tile','flicker','slash','line'],CLN=40,CLW=64;
function classTexture(){const d=new Float32Array(CLN*CLW*4);for(const[i,c]of Object.entries(CLASS)){const r=i*CLW*4,tile=Array.isArray(c.s),str=tile?c.s.join(''):c.s;d.set([MODES.indexOf(c.m||'shade'),str.length,c.k||1,c.o||0, c.w||1,tile?c.s[0].length:c.j||0,tile?c.s.length:c.d||.13,c.t||.3],r);d[r+4*(CLW-1)]=c.f||1;d[r+4*(CLW-1)+1]=c.c||.78;[...str].forEach((ch,j)=>d[r+8+j*4]=ch.charCodeAt(0))}
 const t=new THREE.DataTexture(d,CLW,CLN,THREE.RGBAFormat,THREE.FloatType);t.needsUpdate=true;return t}

/* Surface textures, computed per sample so they need no image files. Each takes a point on the surface
   (q flat across it, p in the round), changes the colour c and gives a height h, which then tilts the light.
   The numbers are the materials in CLASS. */
const TEXTURE=`
 float h31(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
 float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h31(i),h31(i+vec3(1,0,0)),f.x),mix(h31(i+vec3(0,1,0)),h31(i+vec3(1,1,0)),f.x),f.y),mix(mix(h31(i+vec3(0,0,1)),h31(i+vec3(1,0,1)),f.x),mix(h31(i+vec3(0,1,1)),h31(i+vec3(1,1,1)),f.x),f.y),f.z);}
 float h21(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
 /* irregular cells: distance to the middle, distance to the border, a random number for the cell */
 vec3 vor(vec2 p){vec2 i=floor(p),f=p-i;float a=9.,b=9.,id=0.;for(int y=-1;y<2;y++)for(int x=-1;x<2;x++){vec2 g=vec2(x,y);float h=h21(i+g);vec2 r=g+.15+.7*vec2(h,fract(h*57.3))-f;float d=dot(r,r);if(d<a){b=a;a=d;id=h;}else if(d<b)b=d;}return vec3(sqrt(a),sqrt(b)-sqrt(a),id);}
 float crack(vec2 q,float w){vec2 e=q+.35*vec2(n3(vec3(q*3.,1.)),n3(vec3(q*3.,7.)));return smoothstep(w,0.,vor(e).y);}
 void bricks(vec2 q,vec2 s,out float gap,out float id){q/=s;float r=floor(q.y);q.x+=mod(r,2.)*.5;vec2 f=fract(q),e=min(f,1.-f)*s;gap=smoothstep(.008,.03,min(e.x,e.y));id=h21(vec2(floor(q.x),r));}
 void surface(int k,vec3 p,vec3 n,vec3 w,float up,float sd,float T,inout vec3 c,out float h,out float ln){
  vec3 a=abs(n);vec2 q=a.y>.6?p.xz:a.x>a.z?p.zy:p.xy;h=0.;ln=0.;float g=n3(w*7.),f=n3(w*19.);
  if(k==1){float bl=n3(vec3(w.x*15.,3.,w.z*5.5)),cl=n3(vec3(w.xz*2.6,2.)),b=smoothstep(.62,.72,n3(vec3(w.xz*.6,4.))+.12*(g-.5));
   c*=(.4+1.*bl)*(.55+.9*cl);c=mix(c,vec3(.17,.12,.06)*(.5+1.*f),b);h=.05*bl*(1.-b);}
  else if(k==2){vec2 e=w.xz+.05*vec2(g,f);vec3 v=vor(e*vec2(2.5,3.1));float wear=smoothstep(.55,.62,n3(vec3(w.xz*.8,9.))+.1*(g-.5)),s=smoothstep(.07,.2,v.y);
   vec3 st=mix(c,vec3(dot(c,vec3(.33)))*vec3(1.12,1.04,.95),.5)*(.45+1.15*v.z)*(.9+.2*f);c=mix(mix(c*.3,st,s),c*(.16+.8*g*g),wear);h=.09*sqrt(s)*(1.-wear)*(1.-.4*v.x);}
  else if(k==3){vec3 v=vor(w.xz*4.6);float l=smoothstep(.42,.3,v.x)*step(.45,v.z);c*=.55+.8*g;c=mix(c,mix(vec3(.34,.13,.03),vec3(.3,.23,.05),fract(v.z*9.))*(.6+.6*f),l);h=.03*l;}
  else if(k==5){c*=.45+1.1*n3(vec3(w.x*17.,w.y*6.,w.z*17.));c*=.8+.4*g;h=.03*g;}
  else if(k==6){vec3 v=vor(q*8.+sd);c*=(.55+.75*v.z)*(.55+.6*smoothstep(0.,.3,v.y));h=.05*smoothstep(0.,.4,v.y);}
  else if(k==7){float s=n3(vec3(q.x*26.,q.y*2.6,sd*9.)),kn=vor(q*vec2(6.,2.2)+sd).x;c*=.5+.85*s;c*=.55+.45*smoothstep(.1,.22,kn);h=.02*s;}
  else if(k==8||k==24){float cr=k==8?crack(q*2.4+sd*7.,.07):crack(w.xz*1.1+3.,.05)*step(.5,sd);c*=(.62+.55*g+.35*f)*(1.-.6*cr);h=.05*g-.02*cr;
   float mo=smoothstep(.5,.75,up)*smoothstep(.45,.62,n3(w*2.6+3.));c=mix(c,vec3(.1,.2,.05)*(.6+f),mo*(k==8?.85:.3));}
  else if(k==9){float m=smoothstep(.6,.66,n3(vec3(w.xy*2.1,w.z*2.1+5.))),gp,id;bricks(q,vec2(.24,.115),gp,id);float cr=crack(q*1.6,.035);
   vec3 pl=c*(.74+.3*g+.12*f)*(1.-.5*cr)*(.72+.28*smoothstep(-.6,-.2,p.y));c=mix(pl,mix(c*.2,vec3(.42,.15,.08)*(.6+.7*id),gp),m);h=mix(.02*g,.03*gp-.03,m);ln=max(step(.5,cr)*step(m,.5),step(gp,.5)*step(.5,m));c=mix(c,vec3(.3,.2,.13),ln*m);}
  else if(k==10){float y=q.y-.03,e=y>0.?length(vec2(q.x,y)):abs(q.x);e/=.165;c*=(.7+.5*n3(vec3(q.x*24.,q.y*4.,sd)))*(.85+.3*g);float dk=step(.86,e);c*=1.-.45*dk-.3*step(1.02,e);h=-.04*smoothstep(.6,1.,e);}
  else if(k==11){float pit=smoothstep(.62,.75,n3(w*11.));c*=(.7+.45*g+.2*f)*(1.-.45*pit);float mo=smoothstep(.56,.7,n3(w*2.2+8.));c=mix(c,vec3(.07,.13,.06)*(.6+f),mo*.55);h=.03*f-.03*pit;}
  else if(k==12){vec2 t=fract(w.xz)-.5,ti=floor(w.xz);float id=h21(ti+3.),cr=crack(w.xz*1.1,.085)*step(.45,id),e=max(abs(t.x),abs(t.y));c*=(.62+.55*g+.3*f)*(1.-.65*cr);c*=1.-.35*smoothstep(.36,.5,e);h=.03*g-.04*cr-.04*smoothstep(.4,.5,e);ln=step(.3,cr);
   if(id>.86){float r=abs(length(t)-.3),d=abs(abs(t.x)+abs(t.y)-.17),l=smoothstep(.045,.015,min(r,d));c*=1.+1.1*l;ln=max(ln,step(.5,l));}}
  else if(k==13){float an=atan(p.z,p.x),fo=sin(an*9.+sin(p.y*7.)*.8);c*=.8+.24*fo;c*=.88+.24*step(.5,fract((q.x+q.y)*13.));h=.012*fo;}
  else if(k==15||k==37){float s=n3(vec3(p.x*34.,p.y*9.,p.z*(k==37?9.:34.)));c*=.5+.95*s;h=.018*s;}
  else if(k==16){float s=n3(vec3(q.x*34.,q.y*7.,sd));c*=.74+.45*s;h=.006*s;}
  else if(k==17){c*=(.74+.4*n3(p*22.))*(1.-.4*crack(q*7.,.05));}
  else if(k==20){vec2 t=abs(fract(w.xz*2.)-.5);float d=t.x+t.y,l=smoothstep(.08,.03,abs(d-.36)),s=smoothstep(.13,.07,d);if(c.r>c.g*3.){c*=.65+.5*step(d,.36);c=mix(c,vec3(.62,.38,.08),max(l,s));ln=step(.5,l);}c*=.75+.4*f;}
  else if(k==32){vec3 v=vor(q*2.3+sd);float s=smoothstep(.07,.03,abs(v.y-.05))*step(.4,fract((q.x+q.y)*7.));c*=(.6+.6*v.z)*(.8+.35*n3(vec3(q.x*30.,q.y*30.,1.)));c=mix(c,vec3(.5,.42,.28),s*.7);h=.02*smoothstep(0.,.1,v.y);}
  else if(k==33){float an=atan(p.z,p.x)*2.546,zz=abs(fract(an)-.5)*.12,l=smoothstep(.022,.008,abs(p.y-.03-zz));c=mix(c*(.78+.35*g),vec3(.75,.58,.34),l);ln=step(.4,l);}
  else if(k==35){vec3 v=vor(q*9.+vec2(0.,-T*.35));c*=.8+.75*smoothstep(.24,.1,v.x)*step(.55,v.z);}
  else if(k==36){c*=.55+.95*n3(vec3(p.x*10.,p.y*5.-T*1.6,p.z*10.));}
  else c*=.86+.2*g+.1*f;}
`;
/* One physically based material for everything. Vertex attribute pbr = roughness, metalness, glow, sway.
   glow of 2 or more means "lit at night only" (windows, lamps). */
function makeMat(o={}){
 const m=new THREE.MeshStandardMaterial({vertexColors:true,side:o.double?THREE.DoubleSide:THREE.FrontSide});
 m.onBeforeCompile=s=>{Object.assign(s.uniforms,U);
  s.vertexShader='attribute vec4 pbr;attribute vec3 tex;attribute float gid;flat varying float vG,vS;varying vec3 vT;varying vec4 vP;varying vec3 vW;uniform float uT;\n'+s.vertexShader.replace('#include <begin_vertex>',`#include <begin_vertex>
   vP=pbr;vG=gid;vec4 w0=vec4(0.,0.,0.,1.);
   #ifdef USE_INSTANCING
   w0=instanceMatrix*w0;
   #endif
   w0=modelMatrix*w0;vT=tex;
   #ifdef USE_INSTANCING
   vS=fract(w0.x*.37+w0.z*.73);
   #else
   vS=0.;
   #endif
   transformed.x+=pbr.w*(sin(uT*1.5+w0.x*.9+w0.z*.6)+.4*sin(uT*3.7+w0.z*2.));
   vec4 w1=vec4(transformed,1.);
   #ifdef USE_INSTANCING
   w1=instanceMatrix*w1;
   #endif
   vW=(modelMatrix*w1).xyz;`);
  s.fragmentShader=`flat varying float vG,vS;varying vec3 vT;float cls;uniform float uEx;varying vec4 vP;varying vec3 vW;uniform float uT,uNight;uniform vec3 uPl,uV;float tH=0.;
   ${TEXTURE}
  `+s.fragmentShader.replace('#include <color_fragment>',`#include <color_fragment>
   cls=vG;${o.ground?`{float e=.5+.5*(n3(vW*5.)-.5);cls=vP.y>e?2.:vP.z>e?3.:1.;}`:''}
   ${o.cut?`{vec3 q=vW-uPl;float al=dot(q,uV),rr=length(q-uV*al);if(al>.55&&rr<1.15)discard;}`:''}
   ${o.water?'':`{float tl;vec3 tn=normalize(cross(dFdx(vT),dFdy(vT))+1e-9),wn=normalize(cross(dFdx(vW),dFdy(vW))+1e-9);surface(int(cls+.5),vT,tn,vW,wn.y,vS,uT,diffuseColor.rgb,tH,tl);if(tl>.5)cls=38.;}`}
   ${o.water?`vec2 wq=vW.xz*vec2(1.5,2.6)+.3*vec2(n3(vec3(vW.xz*2.,uT*.4)),n3(vec3(vW.zx*2.,uT*.5)))+vec2(uT*.12,0.);float wv=n3(vec3(vW.xz*2.2+uT*.25,uT*.5)),rp=smoothstep(.13,.02,vor(wq).y);diffuseColor.rgb*=.65+.5*wv;diffuseColor.rgb+=vec3(.16,.32,.36)*rp*(.35+wv);`:''}`)
   .replace('#include <roughnessmap_fragment>','float roughnessFactor=vP.x;').replace('#include <metalnessmap_fragment>',o.ground?'float metalnessFactor=0.;':'float metalnessFactor=vP.y;')
   .replace('#include <normal_fragment_maps>',o.water?`normal=normalize(normal+vec3(cos(vW.x*7.+uT*1.7)*.12+cos(vW.z*11.-uT*2.1)*.08,0.,sin(vW.z*8.+uT*1.3)*.12));`:`{vec3 vp=-vViewPosition,sx=dFdx(vp),sy=dFdy(vp),r1=cross(sy,normal),r2=cross(normal,sx);float dt=dot(sx,r1);vec3 gr=sign(dt)*(dFdx(tH)*r1+dFdy(tH)*r2);normal=normalize(abs(dt)*normal-gr*.8+normal*1e-9);}`)
   .replace('#include <emissivemap_fragment>',(o.ground?'':'totalEmissiveRadiance+=diffuseColor.rgb*(vP.z>=2.?(vP.z-2.)*uNight:vP.z)*3.;')+(o.actor?`float rim=1.-max(0.,dot(normal,normalize(vViewPosition)*0.+vec3(0.,0.,1.)));totalEmissiveRadiance+=diffuseColor.rgb*(.13+.1*uNight)+(diffuseColor.rgb*.5+.12)*pow(rim,3.)*.55;`:''))
   .replace('#include <dithering_fragment>',`gl_FragColor.a=cls+clamp(dot(gl_FragColor.rgb,${LUM})/(dot(diffuseColor.rgb,${LUM})+.03)*.5*uEx,0.,.9);`)};
 m.customProgramCacheKey=()=>JSON.stringify(o);return m}

const R={cols:0,rows:0,cw:5,ch:8,zoom:6.1,fx:0,fz:0,rx:0,ry:0,flash:0,size:1,fade:1,touch:false,minw:6,solid:.62};
let gfx,scene,camera,sun,hemi,lantern,pools=[];
const FS=(frag,uniforms)=>new THREE.ShaderMaterial({uniforms,depthTest:false,depthWrite:false,vertexShader:'varying vec2 v;void main(){v=uv;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:'precision highp sampler2D;varying vec2 v;\n'+frag});
const quad=new THREE.Mesh(new THREE.PlaneGeometry(2,2)),qs=new THREE.Scene(),qc=new THREE.OrthographicCamera(-1,1,1,-1,0,1);quad.frustumCulled=false;qs.add(quad);
const S0=v=>({value:v});let rtS,rtP,rtG,mPost,mCell,mOut,atlas,uatlas,shapes,ui,uiTex;

function initGfx(canvas){
 gfx=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});gfx.setPixelRatio(1);gfx.autoClear=true;
 gfx.shadowMap.enabled=true;gfx.shadowMap.type=THREE.PCFSoftShadowMap;gfx.toneMapping=THREE.NoToneMapping;gfx.info.autoReset=false;
 scene=new THREE.Scene();gfx.setClearColor(0,0);camera=new THREE.OrthographicCamera(-1,1,1,-1,1,80);
 sun=new THREE.DirectionalLight(0xffffff,3);sun.castShadow=true;sun.shadow.mapSize.setScalar(R.touch?1024:2048);Object.assign(sun.shadow.camera,{left:-13,right:13,top:13,bottom:-13,near:1,far:60});sun.shadow.bias=-.0006;sun.shadow.normalBias=.03;sun.shadow.radius=2.5;
 hemi=new THREE.HemisphereLight(0xffffff,0x443322,1);scene.add(sun,sun.target,hemi);
 const pt=(sh)=>{const l=new THREE.PointLight(0xffaa66,0,9,1.7);if(sh){l.castShadow=true;l.shadow.mapSize.set(512,512);l.shadow.bias=-.004;l.shadow.normalBias=.04;l.shadow.radius=2;l.shadow.camera.near=.3}scene.add(l);return l};
 lantern=pt(1);lantern.decay=1.05;lantern.shadow.camera.near=.62;for(let i=0;i<7;i++)pools.push({l:pt(i<2),src:null,f:0});
 /* tone and contact shadows, still at sample resolution */
 mPost=FS(`uniform sampler2D tC,tD;uniform vec2 px;uniform float R,expo;
  float D(vec2 o){return 1.+79.*texture2D(tD,v+o*px).x;}
  void main(){vec3 c=texture2D(tC,v).rgb;float d=D(vec2(0)),l=D(vec2(-1,0)),r=D(vec2(1,0)),b=D(vec2(0,-1)),t=D(vec2(0,1));
   float gx=clamp(abs(r-d)<abs(d-l)?r-d:d-l,-.2,.2),gy=clamp(abs(t-d)<abs(d-b)?t-d:d-b,-.2,.2),ao=0.;
   for(int i=0;i<14;i++){float a=float(i)*2.4,q=R*(.25+.75*fract(float(i)*.618));vec2 o=floor(vec2(cos(a),sin(a))*q+.5);float z=d+gx*o.x+gy*o.y-D(o);ao+=smoothstep(.03,.16,z)*(1.-smoothstep(.45,1.1,z));}
   c*=expo*(1.-1.1*ao/14.);c=c*(2.51*c+.03)/(c*(2.43*c+.59)+.14);gl_FragColor=vec4(pow(clamp(c,0.,1.),vec3(1./2.2)),clamp(ao/7.,0.,1.));}`,{tC:S0(null),tD:S0(null),px:S0(new THREE.Vector2()),R:S0(8),expo:S0(1)});
 mCell=FS(`uniform sampler2D tC,tA,tD,tK,tS;uniform vec2 grid,org,unit,arc;uniform float T;
  float H(vec2 p){vec3 q=fract(vec3(p.xyx)*.1031);q+=dot(q,q.yzx+33.33);return fract((q.x+q.y)*q.z);}
  float dep(ivec2 q){return 1.+79.*texelFetch(tD,clamp(q,ivec2(0),ivec2(grid)*ivec2(4,6)-1),0).x;}
  vec4 K(int c,int i){return texelFetch(tK,ivec2(i,c),0);}
  vec3 term(vec3 c){float mx=max(c.r,max(c.g,c.b)),mn=min(c.r,min(c.g,c.b));if(mx-mn<.24*mx||mx<.4)return vec3((floor((mx*255.-8.)/10.+.5)*10.+8.)/255.)*(mx<.4?mix(vec3(1.),c/max(mx,.001),.6):vec3(1.));vec3 q=c*255.,lo=step(vec3(47.),q)*95.,hi=95.+floor((q-95.)/40.+.5)*40.;return mix(lo,clamp(hi,95.,255.),step(vec3(115.),q))/255.;}
  void main(){ivec2 o=ivec2(gl_FragCoord.xy),b=o*ivec2(4,6);vec2 w=floor(vec2(o)+org+.5);
   float dm=99.;for(int i=0;i<24;i++)dm=min(dm,dep(b+ivec2(i%4,i/4)));
   int n=0;for(int i=0;i<24;i++)if(dep(b+ivec2(i%4,i/4))<dm+.3)n++;float lim=n>=4?dm+.3:99.;
   float cnt[40];for(int i=0;i<40;i++)cnt[i]=0.;
   for(int i=0;i<24;i++){ivec2 q=b+ivec2(i%4,i/4);int id=int(texelFetch(tC,q,0).a);if(id>0&&id<40&&dep(q)<=lim)cnt[id]+=1.;}
   int k=0;float best=0.;for(int i=1;i<40;i++)if(cnt[i]>0.){float s=cnt[i]*K(i,1).x;if(s>best){best=s;k=i;}}
   if(k==0){gl_FragColor=vec4(0.,0.,0.,32./255.);return;}
   vec4 k0=K(k,0),k1=K(k,1);int N=int(k0.y),mode=int(k0.x);
   /* average colour of this surface, and its brightness in six parts of the cell */
   vec3 c=vec3(0);float m=0.,dk=0.,rl=0.,L[6],lo=9.,hi=0.;for(int i=0;i<6;i++)L[i]=0.;
   for(int i=0;i<24;i++){ivec2 q=b+ivec2(i%4,i/4);vec4 s=texelFetch(tC,q,0);vec3 a=texelFetch(tA,q,0).rgb;float d=dep(q);L[(i%4)/2+(2-i/8)*2]+=max(dot(a,vec3(.3,.59,.11)),max(a.r,max(a.g,a.b))*.62)*.25;if(int(s.a)==k&&d<=lim){c+=a;dk+=d;rl+=fract(s.a);m++;}}
   c/=m;dk/=m;rl/=m;for(int i=0;i<6;i++){lo=min(lo,L[i]);hi=max(hi,L[i]);}
   float mx=max(c.r,max(c.g,c.b))+.001,lum=max(dot(c,vec3(.3,.59,.11)),mx*.62),g=32.,h=H(w+float(k)*17.);
   /* how full of ink the cell should be: light on the surface, partly its own brightness */
   float ink=clamp(mix(pow(lum,.85)*1.25,rl*1.1,.3),0.,1.)*K(k,63).x,kb=k0.z;
   if(mode==0){
    float u=.1+.9*ink+(h-.5)*2.*k1.y*(.35+ink);g=K(k,2+clamp(int(u*k0.y),ink>.05?1:0,N-1)).x;
    if((hi-lo)/(hi+.05)>k1.z+.12&&hi>.07){float bs=1e9;for(int i=1;i<95;i++){vec4 a=texelFetch(tS,ivec2(i,0),0),e=texelFetch(tS,ivec2(i,1),0);float s=e.z;float G[6];G[0]=a.x;G[1]=a.y;G[2]=a.z;G[3]=a.w;G[4]=e.x;G[5]=e.y;for(int j=0;j<6;j++){float t=pow(L[j]/hi,2.2)*(.25+.85*ink)-G[j];s+=t*t;}if(s<bs){bs=s;g=float(i+32);}}}}
   else if(mode==1){vec2 q=mod(w,k1.yz);g=K(k,2+int(q.x+(k1.z-1.-q.y)*k1.y)).x;}
   else if(mode==2)g=K(k,2+int(H(w+floor(T*9.))*k0.y)).x;
   else if(mode==4){vec2 a=vec2(0);vec3 v=vec3(0);float n=0.;for(int y=-1;y<7;y++)for(int x=-2;x<6;x++)if(int(texelFetch(tC,b+ivec2(x,y),0).a)==k){vec2 p=vec2(float(x)-1.5,float(y)-2.5);a+=p;v+=vec3(p*p,p.x*p.y);n++;}
    a/=n;v=v/n-vec3(a*a,a.x*a.y);float an=.5*atan(2.*v.z,v.x-v.y),d=abs(an);g=d>1.12?124.:d<.42?(a.y<-.7?95.:a.y>1.1?39.:45.):an>0.?47.:92.;}
   else{vec2 q=(vec2(o)+.5-arc)*vec2(1.,1.62);float a=atan(q.y,q.x)+1.5708;g=K(k,2+int(mod(floor(a/.7854+.5),4.))).x;}
   if(k==12){vec2 p=vec2(o)+org;bool jx=floor(p.x*unit.x)!=floor((p.x+1.)*unit.x),jy=floor(p.y*unit.y)!=floor((p.y+1.)*unit.y);if(jx&&jy)g=43.;else if(jx)g=124.;else if(jy)g=45.;if(jx||jy)kb*=.6;}
   /* silhouettes: which way does the nearer surface lie inside this cell and its rim? */
   if(k0.w>.5){vec2 e=vec2(0);float ou=0.,cv=0.;for(int y=-1;y<7;y++)for(int x=-1;x<5;x++){float d=dep(b+ivec2(x,y));vec2 r=vec2(float(x)-1.5,float(y)-2.5);if(d>dk+k1.w+.02*abs(r.y)){ou++;e-=r;}else if(x>=0&&x<4&&y>=0&&y<6)cv++;}
    cv/=24.;if(ou>=5.&&cv<.93){float ax=abs(e.x),ay=abs(e.y);bool rd=k0.w>1.5;kb*=1.35;
     if(ax>ay*2.1)g=rd?(e.x>0.?40.:41.):124.;else if(ay>ax*2.1)g=e.y<0.?(cv<.6?95.:61.):(cv>.6?61.:cv>.35?45.:39.);else g=e.x*e.y<0.?47.:92.;}}
   /* ink covers only part of a cell, so its colour is lifted to keep the scene as bright as it was lit */
   vec3 z=c/mx;z=mix(vec3(dot(z,vec3(.3,.59,.11))),z,1.18);float val=mode==0?clamp(pow(mx,K(k,63).y)*1.3,0.,1.):clamp(.25+.85*mx,0.,1.);
   gl_FragColor=vec4(clamp(z*min(val*kb,1.15),0.,1.),g/255.);}`,{tC:S0(null),tA:S0(null),tD:S0(null),tS:S0(null),tK:S0(classTexture()),grid:S0(new THREE.Vector2()),org:S0(new THREE.Vector2()),unit:S0(new THREE.Vector2()),arc:S0(new THREE.Vector2()),T:S0(0)});mCell.blending=THREE.NoBlending;
 /* print the characters; tO holds interface text written by the game */
 mOut=FS(`uniform sampler2D tF,tO,tG,tU,tP;uniform vec2 cell,ucell,grid,res;uniform float fl,bk;
  void main(){vec2 p=vec2(gl_FragCoord.x,res.y-gl_FragCoord.y),c=floor(p/cell),f=floor(p-c*cell)+.5;vec4 a=texelFetch(tF,ivec2(c.x,grid.y-1.-c.y),0),t=texelFetch(tO,ivec2(floor(p/ucell)),0);bool ui=t.a>0.;if(ui){float q=floor(t.a*255.+.5)-32.;vec2 f2=floor(mod(p,ucell))+.5;gl_FragColor=vec4(t.rgb*texture2D(tU,(vec2(mod(q,16.),floor(q/16.))*ucell+f2)/(vec2(16.,6.)*ucell)).r,1.);return;}
   float g=floor(a.a*255.+.5)-32.;float m=texture2D(tG,(vec2(mod(g,16.),floor(g/16.))*cell+f)/(vec2(16.,6.)*cell)).r;vec3 k=a.rgb;if(!ui&&fl>0.){vec2 e=abs(c/grid-.5);if(max(e.x,e.y)>.5-fl*.22)k=vec3(1.,.2,.15)*max(.5,max(k.r,k.g));}/* the lit scene shows through, with the letters printed over it like ink: bk sets the balance */
   vec2 cf=p/cell/grid;vec3 sc=texture2D(tP,vec2(cf.x,1.-cf.y)).rgb;if(int(g)==0)k=sc;
   gl_FragColor=vec4(sc*bk+k*m*(1.-bk*.72),1.);}`,
  {tP:S0(null),tF:S0(null),tO:S0(null),tG:S0(null),tU:S0(null),ucell:S0(new THREE.Vector2()),cell:S0(new THREE.Vector2()),grid:S0(new THREE.Vector2()),res:S0(new THREE.Vector2()),fl:S0(0),bk:S0(.62)});
}
const FONT='"JetBrains Mono",Consolas,monospace';
function resizeGfx(el){const b=el.getBoundingClientRect();if(b.width<10||b.height<10||!gfx)return;const d=Math.min(devicePixelRatio||1,R.touch?3:2);
 const cw=Math.max(5,Math.round((R.touch?[3.4,4.1,5.5]:[5,6,8])[R.size]*d*(b.width>1600?1.2:1))),ch=Math.round(cw*1.62),W=Math.round(b.width*d),H=Math.round(b.height*d);
 const cols=Math.ceil(W/cw),rows=Math.ceil(H/ch);const ucw=Math.round((b.width<500?7:8.4)*d),uch=Math.round(ucw*1.75);Object.assign(R,{cw,ch,W,H,d,cols,rows,el:b,ucw,uch,uc:Math.ceil(W/ucw),ur:Math.ceil(H/uch)});gfx.setSize(W,H,false);
 for(const r of[rtS,rtP,rtG])r?.dispose();rtS?.depthTexture?.dispose();
 const N=THREE.NearestFilter,L=THREE.LinearFilter,rt=(w,h,f,t)=>new THREE.WebGLRenderTarget(w,h,{minFilter:f,magFilter:f,type:t||THREE.UnsignedByteType,depthBuffer:false,generateMipmaps:false});
 rtS=new THREE.WebGLRenderTarget(cols*SX,rows*SY,{minFilter:N,magFilter:N,type:THREE.HalfFloatType,generateMipmaps:false});rtS.depthTexture=new THREE.DepthTexture(cols*SX,rows*SY,THREE.UnsignedIntType);
 rtP=rt(cols*SX,rows*SY,L);rtG=rt(cols,rows,N);ui=new Uint8Array(R.uc*R.ur*4);uiTex?.dispose();uiTex=new THREE.DataTexture(ui,R.uc,R.ur);uiTex.needsUpdate=true;
 atlas?.dispose();uatlas?.dispose();shapes?.dispose();const G=glyphs(cw,ch,cw/.6);atlas=G.t;uatlas=glyphs(R.ucw,R.uch,R.ucw/.6).t;
 /* how much ink each character has in each sixth of its cell, so characters can be matched to shapes */
 const px=G.x.getImageData(0,0,cw*16,ch*6).data,f=new Float32Array(95*8);let top=0;for(let i=0;i<95;i++)for(let r=0;r<6;r++){const x0=i%16*cw+(r%2?cw>>1:0),x1=i%16*cw+(r%2?cw:cw>>1),y0=(i>>4)*ch+Math.floor((r>>1)*ch/3),y1=(i>>4)*ch+Math.floor(((r>>1)+1)*ch/3);let n=0;for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)n+=px[(y*cw*16+x)*4];n/=255*(x1-x0)*(y1-y0);f[(r<4?i*4+r:95*4+i*4+r-4)]=n;top=Math.max(top,n)}
 for(let i=0;i<95;i++){for(let r=0;r<6;r++)f[r<4?i*4+r:380+i*4+r-4]/=top*.85;f[380+i*4+2]=`/\\|_-=^"',.:;()<>+*#%@o`.includes(String.fromCharCode(32+i))?0:9}
 shapes=new THREE.DataTexture(f,95,2,THREE.RGBAFormat,THREE.FloatType);shapes.needsUpdate=true}
function glyphs(cw,ch,size){const a=document.createElement('canvas');a.width=cw*16;a.height=ch*6;const x=a.getContext('2d',{willReadFrequently:true});x.fillStyle='#000';x.fillRect(0,0,a.width,a.height);x.fillStyle='#fff';x.font=`700 ${size}px ${FONT}`;x.textAlign='center';
 for(let i=0;i<95;i++){x.save();x.beginPath();x.rect(i%16*cw,(i>>4)*ch,cw,ch);x.clip();x.fillText(String.fromCharCode(32+i),(i%16+.5)*cw,((i>>4)+.77)*ch);x.restore()}
 const t=new THREE.CanvasTexture(a);Object.assign(t,{flipY:false,minFilter:THREE.NearestFilter,magFilter:THREE.NearestFilter,generateMipmaps:false});return{t,x}}
/* World units per character. The view moves in whole characters, like a terminal scrolling. */
function frameView(){const vh=Math.max(R.zoom,R.minw*R.H/R.W);R.ux=vh/R.H*R.cw;R.uy=vh/R.H*R.ch;const ic=R.ic=Math.round(R.fx/R.ux),ir=R.ir=Math.round(R.fz*SP/R.uy);
 const X=ic*R.ux,Z=ir*R.uy/SP;Object.assign(camera,{left:-R.cols*R.ux/2,right:R.cols*R.ux/2,top:R.rows*R.uy/2,bottom:-R.rows*R.uy/2});camera.updateProjectionMatrix();
 camera.position.set(X,SP*36,Z+CP*36);camera.lookAt(X,0,Z)}
/* world position to character cell, and mouse position to ground */
const toCell=(x,h,z)=>[R.cols/2+x/R.ux-R.ic,R.rows/2+(z*SP-h*CP)/R.uy-R.ir];
const toGround=(px,py)=>[(px*R.d/R.cw-R.cols/2+R.ic)*R.ux,((py*R.d/R.ch-R.rows/2+R.ir)*R.uy+.45*CP)/SP];
/* interface text, written straight into the character grid */
const toUi=(x,h,z)=>{const c=toCell(x,h,z);return[c[0]*R.cw/R.ucw,c[1]*R.ch/R.uch]};
const uiClear=()=>ui&&ui.fill(0);
function put1(c,r,ch,k){if(c<0||r<0||c>=R.uc||r>=R.ur)return;const i=(r*R.uc+c)*4;ui[i]=k[0];ui[i+1]=k[1];ui[i+2]=k[2];ui[i+3]=ch}
function print(c,r,s,k){c=Math.round(c);r=Math.round(r);for(let i=0;i<s.length;i++)put1(c+i,r,s.charCodeAt(i)<127?s.charCodeAt(i):63,k)}
function box(c,r,w,h,k,title=''){for(let y=0;y<h;y++)for(let x=0;x<w;x++){const e=y===0||y===h-1,f=x===0||x===w-1;put1(c+x,r+y,e&&f?43:e?45:f?124:32,k)}if(title)print(c+2,r,'[ '+title+' ]',k)}
function pass(m,t){quad.material=m;gfx.setRenderTarget(t);gfx.render(qs,qc)}
function draw(){if(!rtS)return;gfx.info.reset();frameView();U.uEx.value=mPost.uniforms.expo.value;gfx.setRenderTarget(rtS);gfx.render(scene,camera);
 let u=mPost.uniforms;u.tC.value=rtS.texture;u.tD.value=rtS.depthTexture;u.px.value.set(1/(R.cols*SX),1/(R.rows*SY));u.R.value=.3/(R.ux/SX);pass(mPost,rtP);
 u=mCell.uniforms;u.tC.value=rtS.texture;u.tA.value=rtP.texture;u.tD.value=rtS.depthTexture;u.tS.value=shapes;u.grid.value.set(R.cols,R.rows);u.org.value.set(R.ic-R.cols/2,-R.ir-R.rows/2);u.unit.value.set(R.ux,R.uy/SP);u.T.value=U.uT.value;const a=toCell(U.uPl.value.x,.6,U.uPl.value.z);u.arc.value.set(a[0],R.rows-a[1]);pass(mCell,rtG);
 uiTex.needsUpdate=true;u=mOut.uniforms;u.tP.value=rtP.texture;u.bk.value=R.solid;u.tF.value=rtG.texture;u.tO.value=uiTex;u.tG.value=atlas;u.tU.value=uatlas;u.ucell.value.set(R.ucw,R.uch);u.cell.value.set(R.cw,R.ch);u.grid.value.set(R.cols,R.rows);u.res.value.set(R.W,R.H);u.fl.value=clamp(R.flash,0,1);pass(mOut,null)}
/* The current frame as plain text */
function frameText(){const b=new Uint8Array(R.cols*R.rows*4);gfx.readRenderTargetPixels(rtG,0,0,R.cols,R.rows,b);let s='';for(let r=R.rows-1;r>=0;r--){let l='';for(let c=0;c<R.cols;c++)l+=String.fromCharCode(b[(r*R.cols+c)*4+3]);s+=l.trimEnd()+'\n'}return s}

/* Lamps, torches and spells all want light. The nearest get a real light; the closest two also cast shadows. */
function assignLights(src,x,z,dt,time){const near=src.filter(s=>s.on!==0).map(s=>({s,d:(s.x-x)**2+(s.z-z)**2-(s.pri||0)})).sort((a,b)=>a.d-b.d).slice(0,pools.length).map(o=>o.s);
 for(const p of pools){const keep=p.src&&near.includes(p.src);p.f=clamp(p.f+(keep?dt*5:-dt*7),0,1);if(!keep&&p.f<=0)p.src=null}
 for(const s of near)if(!pools.some(p=>p.src===s)){const p=pools.find(p=>!p.src);if(!p)break;p.src=s;p.f=s.fast?1:0}
 for(const p of pools){const s=p.src;if(!s){p.l.intensity=0;continue}p.l.position.set(s.x,s.h,s.z);p.l.color.setRGB(...s.c);p.l.distance=s.r;const f=s.still?1:.86+.1*Math.sin(time*11+s.x*7)+.07*Math.sin(time*23+s.z*5);p.l.intensity=s.i*p.f*f*(s.night?U.uNight.value:1);if(p.l.castShadow)p.l.shadow.autoUpdate=p.l.intensity>.05}}
/* time of day: 0 midnight, .25 dawn, .5 noon, .75 dusk */
/* flat-coloured shapes that carry a material number: danger circles, sword arc */
const inkMat=(cls,c)=>new THREE.ShaderMaterial({uniforms:{c:{value:new THREE.Color(...c)}},depthWrite:false,side:THREE.DoubleSide,blending:THREE.NoBlending,vertexShader:'void main(){gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:`uniform vec3 c;void main(){gl_FragColor=vec4(c,${cls}.8);}`});
const V3=(a,b,t)=>[lerp(a[0],b[0],t),lerp(a[1],b[1],t),lerp(a[2],b[2],t)];
function daylight(t,x,z,dark){const e=Math.sin((t-.25)*6.2832),ax=Math.cos((t-.25)*6.2832)*(e>=0?1:-1),k=smooth(0,.55,e);
 if(dark){sun.color.setRGB(.45,.6,1);sun.intensity=dark.moon;hemi.color.setRGB(...dark.sky);hemi.groundColor.setRGB(...dark.ground);hemi.intensity=1;U.uNight.value=1;sun.position.set(x+4,18,z+6)}
 else{const c=e>=0?V3([1,.46,.2],[1,.92,.78],k):[.42,.58,1];sun.color.setRGB(...c);sun.intensity=e>=0?smooth(-.02,.2,e)*lerp(3.6,4.2,k):smooth(.02,.3,-e)*1.15;
  const q=smooth(-.25,.35,e),s=V3([.17,.24,.52],[.75,.9,1.15],q),du=Math.exp(-(e*e)/.05);hemi.color.setRGB(s[0]+du*.35,s[1]+du*.1,s[2]+du*.12);hemi.groundColor.setRGB(.12+q*.3,.12+q*.22,.16+q*.1);hemi.intensity=lerp(1.05,1.5,q);U.uNight.value=1-smooth(.02,.32,e);
  const gx=Math.round(x),gz=Math.round(z);sun.position.set(gx+ax*17,10+14*Math.abs(e),gz+11);sun.target.position.set(gx,0,gz);sun.target.updateMatrixWorld();return}
 sun.target.position.set(x,0,z);sun.target.updateMatrixWorld()}
