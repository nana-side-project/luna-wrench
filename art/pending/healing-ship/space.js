// Stand-alone mock-up of the "space" set: everything from existing files (rocket.glb, earth maps, rocks.glb) or made by code.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { FullScreenQuad } from 'three/addons/postprocessing/Pass.js';
const V=(x,y,z)=>new THREE.Vector3(x,y,z), D=Math.PI/180;
const rng=(a)=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const R=new THREE.WebGLRenderer({canvas:document.querySelector('#c'),preserveDrawingBuffer:true});
R.setPixelRatio(devicePixelRatio);R.setSize(innerWidth,innerHeight);R.toneMapping=THREE.NoToneMapping;R.info.autoReset=false;
R.shadowMap.enabled=true;R.shadowMap.type=THREE.PCFSoftShadowMap;
const scene=new THREE.Scene();scene.background=new THREE.Color(.0011,.0032,.0085);const cam=new THREE.PerspectiveCamera(45,innerWidth/innerHeight,.1,20000);
const SUN=V(-.80,.20,.56).normalize();
/* ---- stars: as in sky.ts, all round ---- */
{const n=3200,r=rng(4),p=[],c=[],s=[];for(let i=0;i<n;i++){const v=V(r()-.5,r()-.5,r()-.5).normalize().multiplyScalar(9000);p.push(...v);const m=r()**9,b=.16+1.2*m,w=r()<.3?[1,.85,.7]:[.8,.9,1];c.push(w[0]*b,w[1]*b,w[2]*b);s.push(1.3+1.5*m)}
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('color',new THREE.Float32BufferAttribute(c,3));g.setAttribute('sz',new THREE.Float32BufferAttribute(s,1));
const m=new THREE.ShaderMaterial({transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,uniforms:{uPx:{value:innerHeight*devicePixelRatio/620}},vertexShader:'attribute vec3 color;attribute float sz;varying vec3 c;uniform float uPx;void main(){c=color;gl_PointSize=max(1.5,sz*uPx);gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 c;void main(){float d=length(gl_PointCoord-.5)*2.;gl_FragColor=vec4(c*smoothstep(1.,.2,d),1.);}'});
const pts=new THREE.Points(g,m);pts.frustumCulled=false;scene.add(pts);window.stars=pts}
/* ---- the Moon: a cap of a sphere; its craters are stamped into a height map by code (0 bytes in the download) ---- */
const MR=3000,N=1024,CAP=44*D;
const moonMat=(()=>{const T0=performance.now();const h=new Float32Array(N*N),al=new Float32Array(N*N),r=rng(21);
 // soft noise
 const G=64,gr=new Float32Array((G*4+1)**2).map(()=>r());const no=(x,y)=>{const i=x|0,j=y|0,f=x-i,g=y-j,u=f*f*(3-2*f),w=g*g*(3-2*g),q=(a,b)=>gr[(b&127)*(G*4+1)+(a&127)];return (q(i,j)*(1-u)+q(i+1,j)*u)*(1-w)+(q(i,j+1)*(1-u)+q(i+1,j+1)*u)*w};
 const fb=(x,y,o)=>{let s=0,a=1,n=0;for(let k=0;k<o;k++){s+=a*no(x+k*17,y+k*31);n+=a;a*=.55;x*=2;y*=2}return s/n};
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){const u=x/N,v=y/N,b=fb(u*5+3,v*5+1,5),f=fb(u*62,v*62,4);h[y*N+x]=(f-.5)*1.5+(fb(u*125,v*125,2)-.5)*.9;const mare=Math.min(1,Math.max(0,(b-.44)/.1));al[y*N+x]=1-.42*(1-mare)+(f-.5)*.25;h[y*N+x]*=.35+.65*mare}
 const crater=(cx,cy,rad,fresh)=>{const R2=rad*2.6,x0=Math.max(0,cx-R2|0),x1=Math.min(N-1,cx+R2|0),y0=Math.max(0,cy-R2|0),y1=Math.min(N-1,cy+R2|0),dep=rad*(.27-.0014*Math.min(90,rad))*(.12+.88*fresh),e=1+.12*Math.sin(cx),ph=cy;
  for(let y=y0;y<=y1;y++)for(let x=x0;x<=x1;x++){const dx=x-cx,dy=(y-cy)*e,a=Math.atan2(dy,dx),q=Math.hypot(dx,dy)/(rad*(1+.03*Math.sin(a*3+ph)+.02*Math.sin(a*7+cx)));if(q>2.6)continue;let z=0;
   if(q<1){z=Math.max(-1,-1.02+1.32*q*q*q*q)*dep;z+=(rad>17?.4:0)*dep*Math.exp(-q*q*30)}else z=dep*.3*Math.exp(-(q-1)*3.2);h[y*N+x]=h[y*N+x]*(q<1?1-.6*fresh*(1-q*q):1)+z;
   if(fresh>.93&&rad>5)al[y*N+x]+=.22*Math.exp(-(q-.6)*1.6)*(.6+.4*Math.sin(a*13+ph)**2)}};
 const list=[];for(let i=0;i<19000;i++)list.push([Math.min(47,1.15*Math.pow(1-r()*.99997,-.47)),r()*N,r()*N,r()**1.5]);list.sort((a,b)=>b[0]-a[0]);for(const c of list)crater(c[1],c[2],c[0],c[0]>20?.25+.75*c[3]:c[3])
 {const c=h.slice();for(let y=1;y<N-1;y++)for(let x=1;x<N-1;x++){const i=y*N+x;h[i]=(c[i]*4+(c[i-1]+c[i+1]+c[i-N]+c[i+N])*2+c[i-N-1]+c[i-N+1]+c[i+N-1]+c[i+N+1])/16}}
 const d=new Uint8ClampedArray(N*N*4),en=v=>127.5+127.5*Math.sign(v)*Math.sqrt(Math.min(1,Math.abs(v)/6));for(let y=0;y<N;y++)for(let x=0;x<N;x++){const i=y*N+x,a=h[y*N+Math.min(N-1,x+1)]-h[y*N+Math.max(0,x-1)],b=h[Math.min(N-1,y+1)*N+x]-h[Math.max(0,y-1)*N+x];d[i*4]=en(a);d[i*4+1]=en(b);d[i*4+2]=al[i]*170;d[i*4+3]=255}
 const t=new THREE.DataTexture(new Uint8Array(d.buffer),N,N);t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=8;t.needsUpdate=true;
 window.moonMs=performance.now()-T0;
 return new THREE.ShaderMaterial({uniforms:{t:{value:t},S:{value:SUN},dt:{value:(()=>{const t=new THREE.TextureLoader().load('/a/textures/regolith_mid.jpg',()=>window.detail=1);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t})()}},vertexShader:'varying vec2 u;varying vec3 n;void main(){u=uv;n=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',
 fragmentShader:`varying vec2 u;varying vec3 n;uniform sampler2D t,dt;uniform vec3 S;void main(){vec4 q=texture2D(t,u);vec2 e=q.rg*2.-1.004,g=e*abs(e)*3.15;vec3 N0=normalize(n),tx=normalize(cross(vec3(0.,0.,1.),N0)),tz=cross(tx,N0);
  vec3 N1=normalize(N0-tx*g.x*-1.-tz*g.y*-1.*-1.);float a=dot(N1,S),b=dot(N0,S);float l=smoothstep(-.04,.30,b)*smoothstep(-.02,.42,a);
  gl_FragColor=vec4(mix(vec3(1.,.80,.60),vec3(1.,.93,.84),smoothstep(.0,.4,b))*pow(q.b*1.5,1.3)*(l*.29)*(.35+1.3*mix(texture2D(dt,u*22.).g,texture2D(dt,u*61.+.3).g,.5)*1.0)+vec3(.0022,.0034,.0062)*q.b,1.);}`})})();
{const seg=140,p=[],uv=[],nn=[],ix=[];for(let j=0;j<=seg;j++)for(let i=0;i<=seg;i++){const x=i/seg*2-1,z=j/seg*2-1,r=Math.hypot(x,z),a=r*CAP*Math.min(1,1),s=r?Math.sin(a)/r:0,n=V(x*s,Math.cos(a),z*s);p.push(...n.clone().multiplyScalar(MR));nn.push(...n);uv.push(i/seg,j/seg);if(i<seg&&j<seg){const q=j*(seg+1)+i;ix.push(q,q+seg+1,q+1,q+1,q+seg+1,q+seg+2)}}
const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(p,3));g.setAttribute('normal',new THREE.Float32BufferAttribute(nn,3));g.setAttribute('uv',new THREE.Float32BufferAttribute(uv,2));g.setIndex(ix);window.moon=new THREE.Mesh(g,moonMat);moon.frustumCulled=false;scene.add(moon)}
/* ---- Earth: sky.ts's shader, on a quad ---- */
const TL=new THREE.TextureLoader(),tex=(u,c)=>TL.loadAsync(u).then(t=>{t.wrapS=THREE.RepeatWrapping;if(c)t.colorSpace=THREE.SRGBColorSpace;return t});
const [em,ec]=await Promise.all([tex('/a/textures/earth.jpg',1),tex('/a/textures/earth_clouds.jpg')]);
const src=await (await fetch('/sky.ts')).text(),frag=src.split('fragmentShader: `varying vec2 vP;')[1].split('`')[0].replace('#include <tonemapping_fragment>','').replace('#include <colorspace_fragment>','');
const earthMat=new THREE.ShaderMaterial({transparent:true,depthWrite:false,premultipliedAlpha:true,blending:THREE.CustomBlending,blendSrc:THREE.OneFactor,blendDst:THREE.OneMinusSrcAlphaFactor,uniforms:{uMap:{value:em},uClouds:{value:ec},uL:{value:V(.75,.3,.6).normalize()},uView:{value:V(2.2,.16,0)}},vertexShader:'varying vec2 vP;void main(){vP=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position.z=gl_Position.w*.99999;}',fragmentShader:'varying vec2 vP;'+frag});
const earth=new THREE.Mesh(new THREE.PlaneGeometry(1,1),earthMat);earth.renderOrder=-1;earth.frustumCulled=false;scene.add(earth);
/* ---- the ship ---- */
const GL=new GLTFLoader(),load=u=>GL.loadAsync(u).then(g=>g.scene);
const ship=new THREE.Group(),body=await load('/rocket.glb');ship.add(body);scene.add(ship);
const node=n=>body.getObjectByName(n),vis=(n,v)=>{const o=node(n);if(o)o.visible=v};
body.position.y=-6;// turn about its middle
vis('Rocket_Far',false);vis('Name_Tail',false);vis('Name_Tail_Dust',false);vis('Wires_Torn',false);vis('Hole_Ember',false);
body.traverse(o=>{if(o.isMesh){o.castShadow=o.receiveShadow=true;if(o.material.name==='Rocket_Hull')o.material.color.setScalar(.8)}});
// the hole is not there yet: a plate over it, and the skirt that the fall tore away (a turned sheet, 2 draw calls)
const plate=new THREE.MeshStandardMaterial({color:0xb9ae9c,roughness:.62,metalness:.25});
const glowTex=(()=>{const c=document.createElement('canvas');c.width=c.height=64;const g=c.getContext('2d'),r=g.createRadialGradient(32,32,0,32,32,32);for(let i=0;i<=12;i++)r.addColorStop(i/12,`rgba(255,255,255,${(Math.exp(-2.2*i/12)*(1-i/12)**1.3).toFixed(4)})`);g.fillStyle=r;g.fillRect(0,0,64,64);return new THREE.CanvasTexture(c)})();
const patch=new THREE.Group();body.add(patch);{const g=new THREE.CylinderGeometry(2.08,2.17,1.0,16,1,true,162*D,36*D);const m=new THREE.Mesh(g,new THREE.MeshStandardMaterial({color:0xa89c88,roughness:.7,metalness:.2,side:THREE.DoubleSide}));m.position.y=1.46;m.castShadow=m.receiveShadow=true;patch.add(m)}window.patch=patch;window.plate=plate;
/* windows (mira-lights.ts) */
const quad=new THREE.PlaneGeometry(1,1),panes=[],glows=[];
for(let i=0;i<12;i++){const az=(15+30*i)*D,q=new THREE.Quaternion().setFromEuler(new THREE.Euler(-14.2*D,az,0,'YXZ'));
 for(const [off,w,h,arr,m] of [[.06,.24,.32,panes,new THREE.MeshBasicMaterial({color:new THREE.Color('#FFA64D').multiplyScalar(2.6)})],[.09,1.3,1.5,glows,new THREE.MeshBasicMaterial({color:new THREE.Color('#FF8A2E'),map:glowTex,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:.6})]]){const o=new THREE.Mesh(quad,m);o.position.set(Math.sin(az)*(1.258+off),8.44,Math.cos(az)*(1.258+off));o.quaternion.copy(q);o.scale.set(w,h,1);body.add(o);arr.push(o)}}
const port=new THREE.Mesh(new THREE.CircleGeometry(.33,28),new THREE.MeshBasicMaterial({color:new THREE.Color('#ffb35c').multiplyScalar(1.6)}));port.position.set(0,7,1.55);body.add(port);
const win=(list,k=1)=>{panes.forEach((p,i)=>{p.visible=list.includes(i);glows[i].visible=p.visible;glows[i].material.opacity=.6*k});port.visible=list.length>0};
/* exhaust: two soft shells in the bell's frame, thin as gas is in a vacuum */
const plume=new THREE.Group();plume.position.set(-.24,1.0,-.04);body.add(plume);
const shell=(p,f)=>new THREE.Mesh(new THREE.LatheGeometry(new THREE.SplineCurve(p.map(([r,y])=>new THREE.Vector2(r,y))).getPoints(20),40),new THREE.ShaderMaterial({transparent:true,depthWrite:false,side:THREE.DoubleSide,blending:THREE.AdditiveBlending,vertexShader:'varying vec2 u;varying float f;void main(){u=uv;vec4 p=modelViewMatrix*vec4(position,1.);f=abs(dot(normalize(normalMatrix*normal),normalize(-p.xyz)));gl_Position=projectionMatrix*p;}',fragmentShader:`varying vec2 u;varying float f;void main(){${f}}`}));
plume.add(shell([[.5,.2],[1.0,-1.2],[2.0,-4.5],[3.4,-10],[4.6,-16]],'float a=pow(f,1.6)*pow(1.-u.y,2.2)*smoothstep(0.,.05,u.y);gl_FragColor=vec4(vec3(1.,.62,.32)*a*.5,1.);'),shell([[.34,.3],[.5,-.6],[.6,-2.2],[.5,-4.5],[.2,-6.5]],'float a=pow(f,2.)*pow(1.-u.y,1.5);gl_FragColor=vec4(vec3(2.6,1.7,.95)*a,1.);'));
/* cold gas from the small thrusters: sprites */
const puffs=[];const puff=(pos,dir,n=16,len=5,op=.18)=>{const r=rng(9+puffs.length);for(let i=0;i<n;i++){const k=(i+.5)/n,s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xcfdcff,transparent:true,depthWrite:false,blending:THREE.AdditiveBlending,opacity:op*(1-k)**1.4}));s.position.copy(pos).addScaledVector(dir,.2+k*len).add(V(r()-.5,r()-.5,r()-.5).multiplyScalar(k*len*.28));s.scale.setScalar(.35+k*len*.5);body.add(s);puffs.push(s)}};
/* the stone and the chips */
const rocks=await load('/a/models/rocks.glb');let rk;rocks.traverse(o=>{if(o.isMesh&&!rk)rk=o});
const stone=new THREE.Mesh(rk.geometry,rk.material.clone());rk.geometry.computeBoundingSphere();const sr=rk.geometry.boundingSphere;window.rockName=rk.name;stone.castShadow=true;scene.add(stone);
const chips=new THREE.InstancedMesh(new THREE.TetrahedronGeometry(1,0),new THREE.MeshStandardMaterial({roughness:.55,metalness:.2,side:THREE.DoubleSide}),150);chips.frustumCulled=false;ship.add(chips);
const dust=[];for(let i=0;i<26;i++){const s=new THREE.Sprite(new THREE.SpriteMaterial({map:glowTex,color:0xffe2bd,transparent:true,depthWrite:false,opacity:.2}));dust.push(s);ship.add(s)}
const burst=(at,out,t)=>{const r=rng(3),M=new THREE.Matrix4(),q=new THREE.Quaternion(),pal=['#ff7a24','#e9dfcc','#e9dfcc','#8c8880'];for(let i=0;i<150;i++){const v=out.clone().multiplyScalar(.4+1.5*r()).add(V(r()-.5,r()-.5,r()-.5).multiplyScalar(2.2)).multiplyScalar(.35+r()*.95),p=at.clone().addScaledVector(v,t);q.setFromEuler(new THREE.Euler(r()*6,r()*6,r()*6));const s=.018+.075*r()**3;M.compose(p,q,V(s,s*.35,s*1.4));chips.setMatrixAt(i,M);chips.setColorAt(i,new THREE.Color(pal[r()*4|0]))}
 dust.forEach((s,i)=>{const v=out.clone().multiplyScalar(.3+r()).add(V(r()-.5,r()-.5,r()-.5).multiplyScalar(1.3));s.position.copy(at).addScaledVector(v,t*.8);s.scale.setScalar(.5+t*(.7+r()));s.material.opacity=.035/(.6+t)});chips.instanceMatrix.needsUpdate=true;chips.instanceColor.needsUpdate=true};
/* light */
const sun=new THREE.DirectionalLight(0xfff0dc,4.2);sun.castShadow=true;sun.shadow.mapSize.set(1024,1024);Object.assign(sun.shadow.camera,{left:-9,right:9,top:9,bottom:-9,near:1,far:60});sun.shadow.bias=-.001;sun.shadow.normalBias=.04;scene.add(sun,sun.target);
const hemi=new THREE.HemisphereLight(0x3a4a6c,0x8d7f70,.75);scene.add(hemi);
{const s=new THREE.Scene(),g=new THREE.Mesh(new THREE.SphereGeometry(10,24,12),new THREE.ShaderMaterial({side:THREE.BackSide,vertexShader:'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}',fragmentShader:'varying vec3 d;void main(){float y=normalize(d).y;gl_FragColor=vec4(mix(vec3(.55,.5,.44),vec3(.02,.03,.05),smoothstep(-.35,.1,y)),1.);}'}));s.add(g);scene.environment=new THREE.PMREMGenerator(R).fromScene(s).texture;scene.environmentIntensity=.55}
/* grade, from post.ts */
const rt=new THREE.WebGLRenderTarget(1,1,{type:THREE.HalfFloatType,samples:4});const psrc=await (await fetch('/post.ts')).text();
const gfrag=psrc.split('fragmentShader: `')[2]?.split('`')[0]??psrc.split('fragmentShader: `')[1].split('`')[0];
const gm=new THREE.ShaderMaterial({depthTest:false,depthWrite:false,uniforms:{tScene:{value:null},tBloom:{value:null},uSun:{value:new THREE.Vector4()},uAspect:{value:1.8},uT:{value:0},uExposure:{value:1},uVignette:{value:.35},uGrain:{value:.02},uWarm:{value:0},uHue:{value:.6},uShoulder:{value:0},uContrast:{value:.15},uAmber:{value:0}},vertexShader:'varying vec2 vUv;varying float vSun;void main(){vUv=uv;vSun=0.;gl_Position=vec4(position.xy,0.,1.);}',fragmentShader:gfrag});
const fq=new FullScreenQuad(gm);let bloom;
class Bl extends UnrealBloomPass{}
function draw(){const w=innerWidth*devicePixelRatio,h=innerHeight*devicePixelRatio;rt.setSize(w,h);bloom??=new Bl(new THREE.Vector2(w/2,h/2),.55,.7,1.1);
 const bt=new THREE.WebGLRenderTarget(w,h,{type:THREE.HalfFloatType});R.info.reset();R.setRenderTarget(rt);R.clear();R.render(scene,cam);const cost={calls:R.info.render.calls,tris:R.info.render.triangles};
 // the addon composites into the read buffer: copy, bloom, and subtract by using its own horizontal target
 bloom.render(R,null,rt,0,false);gm.uniforms.tScene.value=rt.texture;gm.uniforms.tBloom.value=new THREE.DataTexture(new Uint8Array(4),1,1);gm.uniforms.tBloom.value.needsUpdate=true;gm.uniforms.uAspect.value=w/h;R.setRenderTarget(null);fq.render(R);bt.dispose();return cost}
const look=(pos,at,fov,roll=0)=>{cam.fov=fov;cam.up.set(Math.sin(roll*D),Math.cos(roll*D),0);cam.position.copy(pos);cam.lookAt(at);cam.updateProjectionMatrix();cam.updateMatrixWorld(true);stars.position.copy(pos);sun.target.position.copy(ship.position);sun.position.copy(ship.position).addScaledVector(SUN,30)};
const sky=(o,dir,size)=>{o.visible=!!dir;if(!dir)return;o.position.copy(cam.position).addScaledVector(dir.clone().normalize(),5000);o.scale.setScalar(size*5000*2/.8);o.quaternion.copy(cam.quaternion)};
const ndc=(x,y)=>V(x,y,.5).unproject(cam).sub(cam.position).normalize();
const facing=n=>{ship.updateMatrixWorld(true);const c=ship.worldToLocal(cam.position.clone()),a=Math.atan2(c.x,c.z);return [...Array(12).keys()].sort((i,j)=>Math.cos((15+30*j)*D-a)-Math.cos((15+30*i)*D-a)).slice(0,n)};window.K={facing,port,THREE,V,D,ship,body,moon,earth,win,plume,puffs,puff,stone,sr,chips,dust,burst,sun,hemi,SUN,gm,draw,look,sky,ndc,cam,scene,node,vis,plate,patch,rng,
 bars:p=>document.querySelectorAll('.b').forEach(e=>e.style.height=p*100+'vh'),sub:(t='',c='')=>{const s=document.querySelector('#s');s.textContent=t;s.className=c},
 clean(){puffs.forEach(s=>s.removeFromParent());puffs.length=0;chips.visible=false;dust.forEach(s=>s.visible=false);stone.visible=false;plume.visible=false;earth.visible=false}};
window.ready=true;
