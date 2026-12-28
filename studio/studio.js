/* The live Make Rent studio. Geometry and light come from Blender (see Bill studio season 1/web/export.py). */
import * as THREE from 'three';
import {EffectComposer} from 'three/addons/postprocessing/EffectComposer.js';
import {RenderPass} from 'three/addons/postprocessing/RenderPass.js';
import {UnrealBloomPass} from 'three/addons/postprocessing/UnrealBloomPass.js';
import {ShaderPass} from 'three/addons/postprocessing/ShaderPass.js';
import {OutputPass} from 'three/addons/postprocessing/OutputPass.js';
import {Reflector} from 'three/addons/objects/Reflector.js';

const V=(x,y,z)=>new THREE.Vector3(x,z,-y);            // Blender to three
const clamp=(v,a=0,b=1)=>Math.min(b,Math.max(a,v)),mix=(a,b,t)=>a+(b-a)*t,ease=t=>t*t*(3-2*t),rad=d=>d*Math.PI/180;
class Spring{constructor(k=90,d=11){this.x=this.v=0;this.k=k;this.d=d}to(t,dt){for(let i=0;i<4;i++){this.v+=((t-this.x)*this.k-this.v*this.d)*dt/4;this.x+=this.v*dt/4}return this.x}}
const css=n=>getComputedStyle(document.documentElement).getPropertyValue(n).trim();

export async function start({season,onReady}){
const base=new URL('.',import.meta.url),phone=matchMedia('(max-width:820px)').matches,weak=phone||navigator.hardwareConcurrency<=4;
const early=window.__early||{},get=async n=>{const r=await(early[n]||fetch(new URL(n,base)));if(!r.ok)throw Error(n+' '+r.status);return r};
/* everything downloads at once; pictures are opened off the main thread */
const names=['room','props','bill'],pics=Promise.all(names.map(async n=>createImageBitmap(await(await get(n+(weak&&n!=='bill'?'-s':'')+'.webp')).blob(),{premultiplyAlpha:'none',colorSpaceConversion:'none'}))),fonts=Promise.all(['800 40px Archivo','400 90px Anton','500 34px "IBM Plex Mono"'].map(f=>document.fonts.load(f).catch(()=>0)));pics.catch(()=>0);
const [J,buf]=await Promise.all([get('studio.json').then(r=>r.json()),get('shapes.bin').then(r=>new Response(r.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer())]);
const canvas=document.createElement('canvas');canvas.id='stage';canvas.setAttribute('aria-hidden','true');
const R=new THREE.WebGLRenderer({canvas,antialias:false,powerPreference:'high-performance'});
R.toneMapping=THREE.NeutralToneMapping;R.toneMappingExposure=1.12;R.outputColorSpace=THREE.SRGBColorSpace;
const scene=new THREE.Scene();scene.background=new THREE.Color(0x020204);
const cam=new THREE.PerspectiveCamera(40,1,.2,80);
const atl={};(await pics).forEach((im,i)=>{const t=atl[names[i]]=new THREE.Texture(im);t.flipY=false;t.colorSpace=THREE.SRGBColorSpace;t.anisotropy=8;t.needsUpdate=true});await fonts;

/* ---------- screens drawn live */
const LIME='#d6fc29',RED='#ff6a3c',BONE='#f5f4ed';
const screen=(w,h)=>{const c=document.createElement('canvas');c.width=w;c.height=h;const t=new THREE.CanvasTexture(c);t.colorSpace=THREE.SRGBColorSpace;t.flipY=true;t.anisotropy=4;return{c,g:c.getContext('2d'),t,w,h}};
const usd=n=>(n<0?'-':'')+'$'+Math.abs(Math.round(n)).toLocaleString('en-US');
const board=screen(1200,1000),face=screen(640,480),wave=screen(320,240),bars=screen(320,240),stat=screen(160,120),due=screen(320,240),monA=screen(400,300),monB=screen(400,300),slip=screen(600,980),dial=screen(400,300);
function drawBoard(day,has,owes){const{g,w,h,t}=board;g.fillStyle='#070807';g.fillRect(0,0,w,h);g.textBaseline='top';g.fillStyle=BONE;g.font='400 120px Anton';g.fillText(`DAY ${day} / ${season.days}`,60,46);
 [['HAS',has,LIME],['OWES',owes,RED]].forEach(([k,v,c],i)=>{const y=270+i*360;g.fillStyle='#3c4032';g.fillRect(60,y-14,1080,5);g.fillStyle='#bec0b4';g.font='400 130px Anton';g.fillText(k,60,y+112);g.fillStyle=c;g.font='400 250px Anton';const s=usd(v);g.fillText(s,1140-g.measureText(s).width,y+18)});t.needsUpdate=true}
function drawSlip(){const{g,w,h,t}=slip;g.fillStyle='#faf8f0';g.fillRect(0,0,w,h);g.fillStyle='#141414';g.textBaseline='top';g.textAlign='center';g.font='400 92px Anton';g.fillText('MAKE RENT.',300,40);let y=200;
 const rows=[['DAY',season.day+' OF '+season.days],0,...season.bill.map(b=>[b[0].split(',')[0].toUpperCase().slice(0,14),usd(b[1])]),0,['OWES',usd(owes)],['HAS',usd(has)]];
 for(const r of rows){if(!r)g.fillRect(40,y+18,520,3);else{g.font='500 36px "IBM Plex Mono"';g.textAlign='left';g.fillText(r[0],40,y);g.textAlign='right';g.fillText(r[1],560,y)}y+=58}
 let x=70,s=4;while(x<530){s=(s*16807)%2147483647;const b=[3,5,8,11][s%4];g.fillRect(x,h-150,b,100);x+=b+[4,6,9][s%3]}g.textAlign='left';t.needsUpdate=true}
const owes=season.bill.reduce((a,b)=>a+b[1],0),has=season.cash+season.sales-season.spent;
/* Bill's face: the same 40 by 30 pixel grid as the show */
const eyes={open(p,c){for(let x=-2;x<2;x++)for(let y=-4;y<4;y++)if(!((x===-2||x===1)&&(y===-4||y===3)))p.push([c+x,11+y])},
 wide(p,c){for(let x=-3;x<3;x++)for(let y=-5;y<5;y++)if(!((x===-3||x===2)&&(y===-5||y===4))&&!(x>=-1&&x<=0&&y>=-2&&y<=1))p.push([c+x,11+y])},
 half(p,c){for(let x=-4;x<4;x++)p.push([c+x,9],[c+x,10]);for(let x=-2;x<2;x++)for(let y=11;y<15;y++)p.push([c+x,y])},
 happy(p,c){for(let x=-5;x<6;x++){const y=8+Math.floor(Math.abs(x)*4/5);p.push([c+x,y],[c+x,y+1])}},
 blink(p,c){for(let x=-4;x<4;x++)p.push([c+x,12],[c+x,13])},
 cash(p,c){for(const[x,y]of[[-2,8],[-1,8],[0,8],[1,8],[2,8],[-3,9],[-3,10],[-2,11],[-1,11],[0,11],[1,11],[2,12],[2,13],[1,14],[0,14],[-1,14],[-2,14],[-3,14],[0,6],[0,7],[0,15],[0,16]])p.push([c+x,y])}};
const mouths={flat:p=>{for(let x=16;x<25;x++)p.push([x,21],[x,22])},smirk:p=>{for(let x=15;x<23;x++)p.push([x,22],[x,23]);p.push([23,21],[23,22],[24,20],[24,21],[25,19],[25,20])},
 smile:p=>{for(let x=-6;x<7;x++){const y=23-Math.floor(x*x/9);p.push([20+x,y],[20+x,y-1])}}};
for(const[k,hh]of[['s',3],['m',5],['l',8]])mouths[k]=p=>{for(let y=0;y<hh;y++){const half=hh>3?6-Math.floor(y*4/(hh-1)):4-(y===hh-1?1:0);for(let x=-half;x<=half;x++)if(y===0||y===hh-1||Math.abs(x)>=half-(hh>3?1:0))p.push([20+x,19+y])}};
let faceKey='';
function drawFace(l,r,m,brow,gx,gy,boot=1){const k=[l,r,m,brow,gx.toFixed(1),gy.toFixed(1),boot.toFixed(2)].join();if(k===faceKey)return;faceKey=k;const{g,w,h,t}=face,s=16;g.globalAlpha=1;g.fillStyle='#000';g.fillRect(0,0,w,h);
 if(boot<1){const a=boot<.5?boot*2:1,b=boot<.5?0:(boot-.5)*2,W=mix(4,600,ease(a)),H=mix(6,440,ease(b));g.globalAlpha=1-b*.6;g.fillStyle='#d8ff9a';g.beginPath();g.roundRect(320-W/2,240-H/2,W,H,Math.min(H/2,40));g.fill();g.globalAlpha=1;t.needsUpdate=true;return}
 const p=[];eyes[l](p,11);eyes[r](p,29);mouths[m](p);if(brow)for(let x=-4;x<5;x++){const y=3+(Math.abs(x)>>1);p.push([29+x,y],[29+x,y+1])}
 g.fillStyle='#d6fc29';g.shadowColor='#b8ff20';g.shadowBlur=18;for(const[x,y]of p)g.fillRect((x+gx)*s+1,(y+gy)*s+1,s-3,s-3);g.shadowBlur=0;g.fillStyle='#0003';for(let y=0;y<h;y+=4)g.fillRect(0,y,w,1);t.needsUpdate=true}
const plain=(s,bg,fn)=>{s.g.fillStyle=bg;s.g.fillRect(0,0,s.w,s.h);fn(s.g);s.t.needsUpdate=true};
plain(monA,'#040604',g=>{g.fillStyle=LIME;for(let i=0;i<3;i++){g.beginPath();g.moveTo(90+i*75,220);g.lineTo(130+i*75,220);g.lineTo(200+i*75,80);g.lineTo(160+i*75,80);g.fill()}});
plain(monB,'#040604',g=>{g.fillStyle=LIME;g.font='400 88px Anton';g.textAlign='center';g.textBaseline='middle';g.fillText(season.started?'DAY '+season.day:'SOON',200,154)});
plain(due,'#040605',g=>{g.fillStyle='#ff6028';g.font='400 100px Anton';g.textAlign='center';g.textBaseline='middle';g.fillText('RENT',160,72);g.fillText('DUE',160,174)});
const BAR=['#c8c8be','#beb428','#28aab4','#3caa3c','#aa3ca0','#b43228','#283caa'];
drawBoard(season.day,0,0);drawSlip();drawFace('open','open','smile',0,0,0,0);
function drawDial(a){plain(dial,'#ffc46e',g=>{g.strokeStyle='#3c1e0a';g.lineWidth=8;g.beginPath();g.arc(200,200,140,Math.PI*1.11,Math.PI*1.89);g.stroke();g.strokeStyle='#140a05';g.beginPath();g.moveTo(200,260);g.lineTo(200+150*Math.sin(a),260-150*Math.cos(a));g.stroke()})}drawDial(-.5);
const IMG={'board.png':board,'mon_a.png':monA,'mon_b.png':monB,'dial.png':dial,'tv_due.png':due,'tv_bars.png':bars,'tv_static.png':stat,'tv_wave.png':wave,'receipt.png':slip};

const roll=new THREE.CanvasTexture(slip.c);roll.colorSpace=THREE.SRGBColorSpace;roll.wrapT=THREE.RepeatWrapping;roll.anisotropy=8;
/* ---------- build the room */
const parts={};for(const n of['set','body','head','armR','armL','chair','print']){parts[n]=new THREE.Group();const p=J.pivots[n];if(p)parts[n].position.set(p[0],p[2],-p[1]);scene.add(parts[n])}
for(const n of['head','armR','armL']){parts[n].position.sub(parts.body.position);parts.body.add(parts[n])}
const home={};for(const n in parts)home[n]=parts[n].position.clone();
const baked=[],glow={},mats={};
function material(c){const who=c.part==='chair'?'chair':c.atlas==='bill'?'bill':'set',key=c.atlas?c.atlas+c.gloss+who:c.mat+(c.part==='print'?'print':'');if(mats[key])return mats[key];let m;
 if(c.atlas){m=new THREE.MeshStandardMaterial({color:0,roughness:c.gloss?.16:.62,metalness:0,emissive:0xffffff,emissiveMap:atl[c.atlas],emissiveIntensity:0,envMapIntensity:c.gloss?(c.atlas==='room'?.03:.85):.28});m.userData.k=J.K[c.atlas];m.userData.who=who;baked.push(m)}
 else{const i=J.mats[c.mat]||{base:[.5,.5,.5]};
  if(c.mat==='Glass')m=new THREE.MeshStandardMaterial({color:0,transparent:true,opacity:.12,roughness:.05,envMapIntensity:1.5,depthWrite:false});
  else if(c.mat==='Receipt')m=new THREE.MeshBasicMaterial({map:c.part==='print'?roll:slip.t,side:THREE.DoubleSide,color:new THREE.Color(.8,.75,.66)});
  else if(c.mat==='Sky')m=new THREE.ShaderMaterial({side:THREE.DoubleSide,uniforms:{l:{value:0}},vertexShader:'varying float y;void main(){y=(modelMatrix*vec4(position,1.)).y;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying float y;uniform float l;void main(){float t=clamp((y+1.)/9.,0.,1.);gl_FragColor=vec4(mix(vec3(.05,.07,.2),vec3(.004,.006,.024),pow(t,.6))*l,1.);}'});
  else if(i.emit){m=new THREE.MeshBasicMaterial();const s=IMG[i.img]||(c.mat==='BILL FACE'?face:null);if(s){m.map=s.t;m.color.setScalar(i.es*1.15)}else m.color.setRGB(...i.emit)}
  else if(c.mat.startsWith('Building'))m=new THREE.MeshBasicMaterial({color:new THREE.Color(...i.base).multiplyScalar(.6)});
  else m=new THREE.MeshStandardMaterial({color:new THREE.Color(...i.base),roughness:Math.max(i.rough,.14),metalness:i.metal,envMapIntensity:1.4});
  if(i.emit||c.mat==='Receipt')glow[key]={m,c:m.color?.clone()};else if(c.mat==='Sky')glow.Sky={m}}
 mats[key]=m;return m}
/* shapes.bin holds steps between neighbours, not raw numbers (see pack.py). This turns them back, exactly. */
const by=new Uint8Array(buf);let NV=0;for(const c of J.chunks)NV+=c.n;let op=0,on_=NV*6,ou=NV*9,ox=NV*13;
for(const c of J.chunks){const g=new THREE.BufferGeometry(),n=c.n,p=new Float32Array(n*3),q=new Int8Array(n*4),u=new Float32Array(n*2),k=c.sz/65535,ku=c.us/65535,flip=!c.atlas;
 for(let a=0,o=op;a<3;a++,o+=n)for(let i=0,v=0;i<n;i++){const z=by[o+i]|by[o+n*3+i]<<8;v=v+(z>>1^-(z&1))&65535;p[i*3+a]=v*k+c.mn[a]}op+=n*6;
 for(let a=0;a<3;a++,on_+=n)for(let i=0,v=0;i<n;i++){const z=by[on_+i];v+=z>>1^-(z&1);q[i*4+a]=v}
 for(let a=0,o=ou;a<2;a++,o+=n)for(let i=0,v=0;i<n;i++){const z=by[o+i]|by[o+n*2+i]<<8;v=v+(z>>1^-(z&1))&65535;const f=v*ku+c.u0[a];u[i*2+a]=a&&!flip?1-f:f}ou+=n*4;
 const ix=new(c.wide?Uint32Array:Uint16Array)(c.i);for(let i=0,top=0,m=c.i;i<m;i++){const d=by[ox+i]|by[ox+m+i]<<8|by[ox+m*2+i]<<16;ix[i]=top-d;if(!d)top++}ox+=c.i*3;
 g.setAttribute('position',new THREE.BufferAttribute(p,3));g.setAttribute('normal',new THREE.BufferAttribute(q,4,true));g.setAttribute('uv',new THREE.BufferAttribute(u,2));
 g.setIndex(new THREE.BufferAttribute(ix,1));const o=new THREE.Mesh(g,material(c));o.userData.mat=c.mat;parts[c.part].add(o)}

/* shine only: the soft light is already baked in */
const L=(col,pw,at,to,ang=.7)=>{const l=new THREE.SpotLight(new THREE.Color(...col),pw,0,ang,.7,2);l.position.copy(at);l.target.position.copy(to);scene.add(l,l.target);l.userData.p=pw;return l};
const lights=[L([1,.87,.72],60,V(-3.3,-2.3,3.5),V(-1.3,1.1,1.6)),L([1,.44,.13],70,V(-3,2.5,2.9),V(-1.3,1.1,1.6)),L([.28,.46,1],50,V(.35,2.45,2.75),V(-1.3,1.1,1.6)),L([.35,.5,1],40,V(3.2,2.7,2.6),V(1.6,.6,.7)),L([1,.52,.22],30,V(-1.7,1.2,4.9),V(-1.7,2.9,2.4),1)];

/* floor mirror: a thin layer of reflection over the baked wood */
let mirror;if(!weak){mirror=new Reflector(new THREE.CircleGeometry(3.5,64),{textureWidth:900,textureHeight:900,clipBias:.002,shader:{name:'floor',uniforms:{color:{value:null},tDiffuse:{value:null},textureMatrix:{value:null},l:{value:0}},
 vertexShader:'uniform mat4 textureMatrix;varying vec4 u;varying vec3 w;void main(){u=textureMatrix*vec4(position,1.);w=(modelMatrix*vec4(position,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`uniform sampler2D tDiffuse;uniform float l;varying vec4 u;varying vec3 w;void main(){vec2 p=u.xy/u.w;vec3 c=vec3(0.);float r=.0035;for(int i=-2;i<=2;i++)for(int j=-3;j<=3;j++)c+=min(texture2D(tDiffuse,p+vec2(float(i)*r,float(j)*r*2.2)).rgb,vec3(3.));c/=35.;float f=pow(1.-abs(normalize(cameraPosition-w).y),3.);gl_FragColor=vec4(c*mix(.1,.62,f)*l,1.);}`}});
 mirror.rotation.x=-Math.PI/2;mirror.position.copy(V(0,.9,.123));mirror.material.transparent=true;mirror.material.blending=THREE.AdditiveBlending;mirror.material.depthWrite=false;mirror.renderOrder=2;scene.add(mirror)}

/* lamp beams and dust */
const beamMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,side:THREE.DoubleSide,uniforms:{l:{value:0},c:{value:new THREE.Color(1,.72,.42)}},vertexShader:'varying float h;varying vec3 n,v;void main(){h=uv.y;vec4 p=modelViewMatrix*vec4(position,1.);n=normalize(normalMatrix*normal);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}',fragmentShader:'varying float h;varying vec3 n,v;uniform float l;uniform vec3 c;void main(){float e=pow(abs(dot(normalize(n),v)),2.2);gl_FragColor=vec4(c*e*h*h*.085*l,1.);}'});
for(const[a,b,r]of[[V(-3.3,.35,4),V(-1.3,1.1,.9),.75],[V(-1.2,.35,4),V(-1.2,.3,.9),.7],[V(.9,.35,4),V(1.6,.6,.15),.95]]){const d=a.distanceTo(b),o=new THREE.Mesh(new THREE.CylinderGeometry(.07,r,d,40,1,true),beamMat);o.position.copy(a).lerp(b,.5);o.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),a.clone().sub(b).normalize());o.renderOrder=3;scene.add(o)}
const DN=weak?90:220,dp=new Float32Array(DN*3);for(let i=0;i<DN;i++){dp[i*3]=mix(-4,3.4,Math.random());dp[i*3+1]=mix(.4,4,Math.random());dp[i*3+2]=mix(-2.6,2.2,Math.random())}
const dust=new THREE.Points(new THREE.BufferGeometry().setAttribute('position',new THREE.BufferAttribute(dp,3)),new THREE.PointsMaterial({size:.012,color:new THREE.Color(1,.8,.55),transparent:true,opacity:.0,depthWrite:false,blending:THREE.AdditiveBlending}));scene.add(dust);
/* a plane crossing the skyline */
const plane=new THREE.Mesh(new THREE.SphereGeometry(.035,8,8),new THREE.MeshBasicMaterial({color:new THREE.Color(6,1,.6)}));scene.add(plane);
/* receipts to throw */
const PN=70,paper=new THREE.InstancedMesh(new THREE.PlaneGeometry(.1,.17),new THREE.MeshBasicMaterial({map:slip.t,side:THREE.DoubleSide,color:new THREE.Color(.85,.8,.7)}),PN),bits=[];paper.frustumCulled=false;paper.count=0;scene.add(paper);
function throwPaper(){for(let i=0;i<PN;i++)bits[i]={p:V(-1.3+Math.random()*.3-.15,.75,1.5),v:new THREE.Vector3((Math.random()-.5)*2.6,3.2+Math.random()*2.4,.4+Math.random()*1.9),r:new THREE.Euler(Math.random()*6,Math.random()*6,0),w:new THREE.Vector3(Math.random()*8-4,Math.random()*8-4,Math.random()*4-2),t:0};paper.count=PN}

/* reflections taken from the room itself */
const plainMat={};baked.forEach(m=>m.emissiveIntensity=m.userData.k);const swap=[];scene.traverse(o=>{const m=o.material;if(o.isMesh&&m.isMeshStandardMaterial){swap.push([o,m]);const k=m.userData.k;o.material=plainMat[m.uuid]??=k?new THREE.MeshBasicMaterial({map:m.emissiveMap,color:new THREE.Color().setScalar(k)}):new THREE.MeshBasicMaterial({color:m.color.clone().multiplyScalar(.25),transparent:m.transparent,opacity:m.opacity,depthWrite:m.depthWrite})}});const pm=new THREE.PMREMGenerator(R),off=V(-1,-.4,1.7);if(mirror)mirror.visible=false;parts.body.visible=false;scene.position.copy(off).negate();scene.updateMatrixWorld(true);const env=pm.fromScene(scene,.02,.1,60).texture;scene.position.set(0,0,0);parts.body.visible=true;if(mirror)mirror.visible=true;const shiny=Object.values(mats).filter(m=>m.isMeshStandardMaterial);for(const m of shiny){m.envMap=env;m.userData.e=m.envMapIntensity}pm.dispose();for(const[o,m]of swap)o.material=m;for(const k in plainMat)plainMat[k].dispose();

/* ---------- camera moves. Each stop: desktop [position, look at, lens width in degrees, slide x, slide y], then phone */
const C=(p,t,f,x=0,y=0)=>({p:V(...p),t:V(...t),f,x,y});
const SHOTS={hero:[C([.35,-6.5,1.7],[.1,1,1.86],61,0,.06),C([-.95,-5.1,1.75],[-.85,1,1.62],40,0,.2)],
 score:[C([-2.7,-1.35,2.3],[-3.35,2.9,2.5],54,-.2,0),C([-3.2,-1.3,2.4],[-3.36,2.9,2.55],31,0,.18)],
 bill:[C([-.8,-2.3,1.68],[-1.02,1.1,1.62],54,.18,.0),C([-.9,-2.6,1.75],[-1.0,1.1,1.72],35,0,.27)],
 secret:[C([-2.7,-1.85,1.98],[-1.28,1.1,1.8],54,-.22,0),C([-2.6,-2.2,1.95],[-1.25,1.1,1.8],32,0,.26)],
 end:[C([1.15,-3.0,1.3],[1.6,.7,.78],50,.23,0),C([1.05,-3.6,1.4],[1.6,.7,.75],33,0,.2)],
 rules:[C([.35,-1.9,2.75],[.42,3,3.08],52,.22,0),C([.4,-1.9,2.8],[.42,3,3.1],36,0,.31)],
 last:[C([.35,-5.2,3.4],[-.2,1,1.4],62,0,.05),C([-.8,-5.4,3.2],[-.7,1,1.3],40,0,.2)]};
const secs=[...document.querySelectorAll('[data-shot]')];
let marks=[],W=0,H=0,comp,bloom,fin,dpr=1;
function measure(){marks=secs.map(s=>{const b=s.getBoundingClientRect();return{k:s.dataset.shot,y:b.top+scrollY+Math.min(b.height,innerHeight)/2-innerHeight/2,e:b.bottom+scrollY-innerHeight}})}
const LIGHT={secret:[.38,1,.25],end:[.2,.22,1.35],bill:[.7,1.05,.6]};
const Grade={uniforms:{tDiffuse:{value:null},t:{value:0},g:{value:0}},vertexShader:'varying vec2 u;void main(){u=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'uniform sampler2D tDiffuse;uniform float t,g;varying vec2 u;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}void main(){vec2 d=u-.5;vec2 o=d*dot(d,d)*(.006+g*.03);vec3 c=vec3(texture2D(tDiffuse,u+o).r,texture2D(tDiffuse,u).g,texture2D(tDiffuse,u-o).b);c*=1.-dot(d,d)*.75;c+=(h(u+fract(t))-.5)*.028;gl_FragColor=vec4(c,1.);}'};
function size(){W=innerWidth;H=canvas.clientHeight||innerHeight;R.setPixelRatio(dpr);R.setSize(W,H,false);cam.aspect=W/H;if(comp){comp.setPixelRatio(dpr);comp.setSize(W,H)}measure()}
dpr=Math.min(devicePixelRatio||1,phone?1.6:1.75);
comp=new EffectComposer(R,new THREE.WebGLRenderTarget(4,4,{type:THREE.HalfFloatType,samples:weak?2:4}));comp.addPass(new RenderPass(scene,cam));bloom=new UnrealBloomPass(new THREE.Vector2(256,256),.26,.5,1.05);comp.addPass(bloom);comp.addPass(new OutputPass());fin=new ShaderPass(Grade);comp.addPass(fin);

/* ---------- Bill */
const sp={};for(const[k,p]of Object.entries({nod:[130,12],yaw:[70,11],tilt:[80,10],lean:[45,9],turn:[40,9],la:[90,10],lz:[70,10],ra:[80,9],rz:[60,9],gx:[300,30],gy:[300,30],bob:[150,13],px:[30,10],py:[30,10],chair:[14,5],set:[26,10],bill:[26,10],lit:[26,10],roll:[20,9],roll2:[60,12]}))sp[k]=new Spring(...p);
const MOOD={open:{},half:{nod:3,lean:-2,l:'half',r:'half',m:'flat'},skeptic:{tilt:-9,yaw:3,nod:-2,la:-14,lz:8,l:'half',r:'open',m:'smirk',b:1},happy:{nod:-5,lean:4,la:-12,ra:8,l:'happy',r:'happy',m:'l'},wide:{nod:-6,lean:-4,l:'wide',r:'wide',m:'s'},cash:{nod:-5,lean:5,ra:10,l:'cash',r:'cash',m:'l'}};
const PLAY={hero:['open',"I'm Bill. I do the books. Tap me."],score:['open','It starts $'+(owes-has)+' behind. Classic.',[-22,-7]],bill:['cash','Everything goes on here. Everything.'],secret:['skeptic','No comment.'],end:['half','Somebody gets that chair. Or nobody does.',[24,3]],rules:['open','I read the fine print. For fun.'],last:['happy',"See you on day 1. Bring receipts."]};
if(season.started)PLAY.score[1]=has<owes?`${usd(owes-has)} short. I'm not worried. You're worried.`:`${usd(has-owes)} ahead. I need to sit down.`;
const say=document.createElement('p');say.id='say';document.body.append(canvas,say);
let mood='open',line='',typed=0,talk=0,over=null,overT=0,nextBlink=2,blink=-9,boot=0,mx=0,my=0,shot='',ding=0,flick=0;
const speak=(t,m,d=3.4)=>{line=t;typed=0;over=m;overT=d};
addEventListener('pointermove',e=>{mx=e.clientX/innerWidth*2-1;my=e.clientY/innerHeight*2-1},{passive:true});
let ac;const bell=()=>{ding=1;try{ac??=new AudioContext();ac.resume();const t=ac.currentTime;for(const[f,a,d]of[[2093,.16,1.6],[4186*1.32,.05,.7],[3140,.05,1]]){const o=ac.createOscillator(),g=ac.createGain();o.frequency.value=f;g.gain.setValueAtTime(a,t);g.gain.exponentialRampToValueAtTime(.0001,t+d);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+d)}}catch{}};
const buzz=()=>{try{ac??=new AudioContext();ac.resume();const t=ac.currentTime,o=ac.createOscillator(),g=ac.createGain();o.type='square';o.frequency.setValueAtTime(420,t);o.frequency.exponentialRampToValueAtTime(70,t+.14);g.gain.setValueAtTime(.045,t);g.gain.exponentialRampToValueAtTime(.0001,t+.16);o.connect(g).connect(ac.destination);o.start(t);o.stop(t+.17)}catch{}};
const POKE=[["Hey. That's my screen.",'skeptic'],['Still not telling you what it sells.','half'],['Ring the bell. I love the bell.','happy'],['I used to be a TV. Now look at me.','open'],['Ooh. Static.','wide']];let poke=0;
const HIT=[['bill',V(-1.32,1.1,1.75),.46],['bill',V(-1.32,1.05,1.25),.42],['bill',V(-.86,.75,1.3),.24],['bill',V(-1.8,.75,1.1),.26],['bell',V(-1.22,-.1,1.0),.17],['chair',V(1.62,.62,.7),.6],['sign',V(.45,2.95,3.3),.95],['tv',V(-3.55,2.4,.8),.62],['board',V(-3.42,2.9,2.7),.85]],ray=new THREE.Raycaster();
const pick=e=>{ray.setFromCamera(new THREE.Vector2(e.clientX/innerWidth*2-1,1-e.clientY/H*2),cam);let b=null,bd=1e9;for(const[n,p,r]of HIT){const d=ray.ray.distanceToPoint(p),z=p.distanceTo(ray.ray.origin);if(d<r&&z<bd&&p.clone().sub(ray.ray.origin).dot(ray.ray.direction)>0){b=n;bd=z}}return b};
const live=t=>!t.closest('a,button,summary,details,.card,footer');
let down=null,zap=0;addEventListener('pointerdown',e=>{down=e.isPrimary&&!e.button?{x:e.clientX,y:e.clientY,t:e.timeStamp}:null},{passive:true});addEventListener('pointercancel',()=>{down=null});
/* iPhones don't send a click for plain parts of the page, so watch the finger itself. A drag or a long press isn't a tap. */
addEventListener('pointerup',e=>{const d=down;down=null;if(!d||Math.hypot(e.clientX-d.x,e.clientY-d.y)>12||e.timeStamp-d.t>700||!live(e.target))return;const h=pick(e);if(h==='bill'){const p=POKE[poke++%POKE.length];speak(...p);zap=1;buzz();sp.nod.v-=230;sp.tilt.v+=300*(poke%2?1:-1);sp.la.v-=260;sp.ra.v-=160}else if(h==='bell'){bell();throwPaper();speak('Ka-ching!','cash',2.6)}else if(h==='chair'){sp.chair.v+=9;speak('Reserved. For a winner.','skeptic')}else if(h==='sign'){flick=1;speak('That sign was expensive. On the bill.','half')}else if(h==='tv'){tvMode=(tvMode+1)%3;speak('My cousins. They still do ads.','open')}else if(h==='board'){count=0;speak('Numbers never lie. AIs, though.','skeptic')}});
addEventListener('pointermove',e=>{document.documentElement.style.cursor=e.pointerType==='mouse'&&live(e.target)&&pick(e)?'pointer':''},{passive:true});
let tvMode=0,count=-1;

/* ---------- every frame */
const from=new THREE.Vector3(),look=new THREE.Vector3(),tmp=new THREE.Vector3(),q=new THREE.Quaternion(),m4=new THREE.Matrix4(),one=new THREE.Vector3(1,1,1);let last=performance.now(),T=.5,sy=scrollY,slow=0,frames=0,printed=0;
function stops(){const y=sy;let i=0;while(i<marks.length-1&&y>=marks[i+1].y)i++;const a=marks[i],b=marks[i+1];if(!b)return[a.k,a.k,0];const hold=Math.max(a.y,a.e);const t=clamp((y-mix(a.y,hold,.75))/Math.max(1,b.y-mix(a.y,hold,.75)));return[a.k,b.k,ease(clamp((t-.12)/.76))]}
function frame(now){requestAnimationFrame(frame);if(document.hidden){last=now;return}const real=(now-last)/1000,dt=Math.min(.05,real);last=now;tick(T<3.2?dt*1.5:dt);
 frames++;if(T>4&&real<.2){slow+=real>.027?1:-.6;slow=Math.max(0,slow);if(slow>45&&dpr>.8){dpr=Math.max(.8,dpr*.8);slow=0;if(mirror&&dpr<1.1)mirror.visible=false;size()}}}
function tick(dt){T+=dt;sy=mix(sy,scrollY,1-Math.exp(-dt*7));const[a,b,t]=stops(),pi=W/H<.9?1:0,A=SHOTS[a][pi],B=SHOTS[b][pi],cur=t>.5?b:a;
 /* lights come on */
 const on=T<.5?0:T<2.1?(Math.sin(T*47)>.1||T>1.7?1:.12)*clamp((T-.5)/1.1):1,room=clamp((T-.9)/1.1),fl=flick>0?(Math.sin(T*70)>0?1:.08):1;flick=Math.max(0,flick-dt*1.1);
 const LT=LIGHT[cur]||[1,1,1],lv={set:Math.max(0,sp.set.to(LT[0],dt)),bill:Math.max(0,sp.bill.to(LT[1],dt)),chair:Math.max(0,sp.lit.to(LT[2],dt))};
 for(const m of baked)m.emissiveIntensity=m.userData.k*mix(.05,1,ease(room))*(flick>0?mix(.8,1,fl):1)*lv[m.userData.who];lights.forEach((l,i)=>l.intensity=l.userData.p*room*(i===3?lv.chair:i===4?lv.set:lv.bill));
 for(const k in glow){const g=glow[k];if(!g.c){g.m.uniforms.l.value=mix(.5,1,room);continue}let s=1;if(k==='Sign bone')s=T>1?on:0;else if(k==='Sign lime')s=(T<1.5?0:T<2.4?(Math.sin(T*61)>.2?1:.06):1)*fl;else if(k==='ONAIR')s=T<2.6?.05:.85+.15*Math.sin(T*3);else if(k==='Beacon')s=Math.sin(T*2.4)>.2?1.3:.05;else if(k.startsWith('Win'))s=.86+.14*Math.sin(T*.6+k.charCodeAt(4)*2+k.charCodeAt(3));else if(k==='Tungsten'||k==='Lamp lens')s=on*(.97+.03*Math.sin(T*9));else if(k==='Lime glow')s=clamp((T-1.2)*2);else if(k==='BILL FACE'||k==='LED')s=T>2.2?1:0;else if(!k.startsWith('Receipt'))s=clamp((T-1.6)*3);else s=mix(.06,1,room);if(k==='Tungsten'||k==='Lamp lens')s*=mix(.3,1,clamp(lv.set));g.m.color.copy(g.c).multiplyScalar(s)}
 if(mirror)mirror.material.uniforms.l.value=room;beamMat.uniforms.l.value=room*(cur==='end'?1.9:1);dust.material.opacity=.55*room;const sh=mix(.05,1,room)*mix(.35,1,clamp(lv.set));for(const m of shiny)m.envMapIntensity=m.userData.e*sh;
 for(let i=0;i<DN;i++){dp[i*3]+=Math.sin(T*.3+i)*dt*.025;dp[i*3+1]+=(.018+.012*Math.sin(i))*dt;if(dp[i*3+1]>4)dp[i*3+1]=.3}dust.geometry.attributes.position.needsUpdate=true;
 plane.position.copy(V(mix(3,13,(T*.018)%1),17,7.2+Math.sin(T*.05)));plane.visible=Math.sin(T*5)>.4;
 /* camera */
 const px=sp.px.to(phone?Math.sin(T*.35)*.4:mx,dt),py=sp.py.to(phone?0:my,dt),intro=1-ease(clamp((T-.4)/3.2));
 from.copy(A.p).lerp(B.p,t);look.copy(A.t).lerp(B.t,t);const arc=Math.sin(t*Math.PI)*(a===b?0:.45);from.z+=arc;from.x+=px*.16+Math.sin(T*.23)*.03;from.y+=-py*.09+Math.sin(T*.31)*.02;from.z+=intro*(phone?1.6:2.4);from.y+=intro*.5;
 cam.position.copy(from);cam.lookAt(look);cam.rotateZ(sp.roll2.to(clamp((scrollY-sy)/H,-1,1)*.07,dt));const hf=rad(mix(A.f,B.f,t));let vf=2*Math.atan(Math.tan(hf/2)/cam.aspect);if(!pi)vf=Math.min(vf,rad(64));cam.fov=vf*180/Math.PI;const sx=mix(A.x,B.x,t),sv=mix(A.y,B.y,t);cam.setViewOffset(W,H,sx*W,sv*H,W,H);cam.updateProjectionMatrix();
 /* scoreboard counts up when you reach it */
 if(cur!==shot){if(cur==='score')count=0;if(cur==='last'&&T>4)throwPaper();shot=cur;over=null;const P=PLAY[cur];mood=P[0];line=T>3.2?P[1]:'';typed=0}
 if(T>3.2&&!line&&!over){line=PLAY[shot][1];typed=0}
 if(count<0&&T>1.8)count=0;if(count>=0&&count<1){count=Math.min(1,count+dt/1.5);const e=1-Math.pow(1-count,3);drawBoard(season.day,has*e,owes*e)}
 /* small screens */
 if(Math.floor(T*15)!==Math.floor((T-dt)*15)){const nz=()=>{const d=stat.g.createImageData(160,120);for(let i=0;i<d.data.length;i+=4){const v=Math.random()*190;d.data[i]=v*.85;d.data[i+1]=v;d.data[i+2]=v*.95;d.data[i+3]=255}stat.g.putImageData(d,0,0);stat.t.needsUpdate=true};
  plain(wave,'#040605',g=>{g.lineWidth=5;for(let k=0;k<3;k++){g.strokeStyle=`rgba(150,255,40,${.9-k*.3})`;g.beginPath();for(let x=0;x<=320;x+=6)g.lineTo(x,120+Math.sin(x*.035+T*4+k*.5)*(60-k*14)*Math.sin(T*1.3+k)*Math.sin(x/320*Math.PI));g.stroke()}});
  if(stat.on!==0)nz();const o=Math.floor(T*2)%7;plain(bars,'#000',g=>{for(let i=0;i<7;i++){g.fillStyle=BAR[(i+(tvMode?o:0))%7];g.globalAlpha=.7;g.fillRect(i*46,0,46,240)}g.globalAlpha=1;if(tvMode===2){g.fillStyle='#0009';g.fillRect(0,0,320,240);g.fillStyle=LIME;g.font='400 74px Anton';g.textAlign='center';g.fillText('AD BREAK',160,146)}});
  drawDial(-.4+.5*talk+.12*Math.sin(T*3))}
 /* paper keeps printing while the bill is on screen */
 roll.offset.y+=dt*sp.roll.to(cur==='bill'?.3:0,dt);
 /* Bill */
 overT-=dt;if(overT<0&&over){over=null;line='';typed=0;if(shot)line=PLAY[shot][1],typed=999}
 const mk=over||mood,M=MOOD[mk],hold=PLAY[shot||'hero'][2];
 if(typed<line.length){typed=Math.min(line.length,typed+dt*26);const ch=line[Math.floor(typed)-1]||' ';talk=/[ .,?!]/.test(ch)?.08:.45+.5*Math.abs(Math.sin(T*17))}else talk=Math.max(0,talk-dt*5);
 const seen=T>2.9;if(T>nextBlink){blink=T;nextBlink=T+2+Math.random()*2.6}boot=clamp((T-2.2)/.7);
 const lx=hold&&!over?hold[0]/26:mx,ly=hold&&!over?hold[1]/20:my,hx=phone&&!hold?Math.sin(T*.7)*.35:lx;
 const yaw=sp.yaw.to((M.yaw||0)+hx*22,dt)+1.8*Math.sin(T*.9+1),nod=sp.nod.to((M.nod||0)+ly*9-6*talk+(seen?0:14),dt)+.8*Math.sin(T*1.7),tilt=sp.tilt.to((M.tilt||0)-hx*2,dt)+1.6*Math.sin(T*1.25);
 parts.head.rotation.set(rad(nod),rad(yaw),rad(-tilt),'YXZ');parts.head.position.y=home.head.y+.012*sp.bob.to(talk,dt);
 parts.body.rotation.set(rad(sp.lean.to((M.lean||0)+1.6*talk+(seen?0:6),dt)+.5*Math.sin(T*1.5)),rad(sp.turn.to(hx*5,dt)+1.2*Math.sin(T*.8)),0);
 parts.armL.rotation.set(rad(sp.la.to((M.la||0)-11*talk,dt)),rad(sp.lz.to(M.lz||0,dt)+3*Math.sin(T*1.6)),0);parts.armR.rotation.set(rad(sp.ra.to((M.ra||0)+4*talk,dt)),0,rad(sp.rz.to(0,dt)+1.5*Math.sin(T*1.4)));
 const gx=sp.gx.to(clamp(hx,-1,1)*2.2,dt),gy=sp.gy.to(clamp(ly,-1,1)*1.6,dt),bl=T-blink<.13&&mk!=='cash'&&mk!=='happy',mo=talk>.7?'l':talk>.35?'m':talk>.12?'s':M.m||'smile';
 drawFace(bl?'blink':M.l||'open',bl?'blink':M.r||'open',mo,M.b,Math.round(gx),Math.round(gy),boot);
 /* tapped: he jumps and his screen glitches */
 if(zap>0){zap=Math.max(0,zap-dt*2.2);const u=1-zap;parts.body.position.y=home.body.y+Math.sin(Math.min(1,u*1.7)*Math.PI)*.075;if(zap>.52){const g=face.g;for(let i=0;i<26;i++){const y=Math.random()*480,h=4+Math.random()*22;g.drawImage(face.c,0,y,640,h,(Math.random()-.5)*150,y,640,h);if(i%3===0){g.fillStyle=['#d6fc2966','#ffffff44','#000a'][Math.random()*3|0];g.fillRect(0,y,640,h*.6)}}faceKey='';face.t.needsUpdate=true}else faceKey=faceKey&&zap>.45?'':faceKey}
 /* chair, bell, paper */
 parts.chair.rotation.y=sp.chair.to(cur==='end'?Math.sin(T*.5)*.35:0,dt);ding=Math.max(0,ding-dt*2);
 if(paper.count){let alive=0;for(let i=0;i<PN;i++){const o=bits[i];o.t+=dt;o.v.y-=4.4*dt;o.v.multiplyScalar(Math.exp(-dt*1.15));if(o.v.y<-.9)o.v.y=-.9;o.p.addScaledVector(o.v,dt);o.p.x+=Math.sin(o.t*3+i)*dt*.25;if(o.p.y>.14){alive++;o.r.x+=o.w.x*dt;o.r.y+=o.w.y*dt;o.r.z+=o.w.z*dt}else{o.p.y=.14;o.r.x=Math.PI/2}paper.setMatrixAt(i,m4.compose(o.p,q.setFromEuler(o.r),one))}paper.instanceMatrix.needsUpdate=true}
 fin.uniforms.t.value=T;fin.uniforms.g.value=T<2.4?.5*(1-room):flick;comp.render(dt);
 /* speech bubble follows his head */
 const show=T>3&&line&&(H>560);tmp.copy(V(-1.32,1.1,2.36));tmp.project(cam);const bx=(tmp.x*.5+.5)*W,by=(-tmp.y*.5+.5)*H;const vis=show&&bx>40&&bx<W-40&&by>30&&by<H*.8;say.className=vis?'on':'';if(vis){const s=line.slice(0,Math.floor(typed));if(say.textContent!==s)say.textContent=s;const w=say.offsetWidth;say.style.transform=`translate(${clamp(bx-w*.42,12,W-w-12).toFixed(1)}px,${Math.max(12,by-say.offsetHeight-14).toFixed(1)}px)`}}
addEventListener('resize',size);new ResizeObserver(measure).observe(document.body);size();sy=scrollY;sp.set.x=sp.bill.x=sp.lit.x=1;R.setRenderTarget(comp.renderTarget1);await R.compileAsync(scene,cam).catch(()=>0);R.setRenderTarget(null);tick(.001);document.documentElement.classList.add('on');onReady?.();requestAnimationFrame(t=>{last=t;frame(t)});
window.__studio={step(s,n=1){for(let i=0;i<n;i++)tick(s)},jump(y){scrollTo(0,y);sy=y},info:()=>({calls:R.info.render.calls,tris:R.info.render.triangles,dpr,T,shot,frames}),cam,SHOTS,parts,R,tick,say,hits:Object.fromEntries([...HIT].reverse().map(([n,p])=>[n,()=>{const v=p.clone().project(cam);return[(v.x*.5+.5)*W,(-v.y*.5+.5)*H]}]))};
}
