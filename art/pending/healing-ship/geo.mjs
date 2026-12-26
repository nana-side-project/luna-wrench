import * as T from '/home/user/luna-wrench/node_modules/three/build/three.module.js';
const o=new T.Group,G=new T.Group;o.add(G);G.position.y=-.5;G.rotation.z=-.2;G.rotation.x=.06;o.rotation.y=.35;o.updateMatrixWorld(true);
const W=(az,y,r)=>{const a=az*Math.PI/180;return G.localToWorld(new T.Vector3(Math.sin(a)*r,y,Math.cos(a)*r))},f=v=>v.toArray().map(x=>x.toFixed(2)).join(',');
const gr=(az,r)=>{const a=(az+20.05)*Math.PI/180;return [Math.sin(a)*r,Math.cos(a)*r].map(x=>x.toFixed(2)).join(',')};
for(const a of [34,148,166,270])console.log('hatch',a,f(W(a,4.54,1.92)));
const c=W(106,6.8,1.6),n=W(106,6.8,2.6).sub(c);console.log('tear',f(c));
for(const [s,x,z] of [['8.2,-3.2',8.2,-3.2],['7.6,-3.9',7.6,-3.9],['bench',6.5,-7.2],['hatch stand',1.2,-5.8],['streak16',10.8,-11.8]]){const h=[34,148,270].map(a=>{const p=W(a,4.54,1.92);return a+':'+Math.hypot(p.x-x,p.z-z).toFixed(2)});console.log(s,'tear off normal',(n.angleTo(new T.Vector3(x,1.5,z).sub(c))*57.3).toFixed(0),h.join(' '))}
console.log('stand fin 227/6.5',gr(227,6.5),'flat 317/5.5',gr(317,5.5),'foot0 105/4.7',gr(105,4.7),'healing cam 12/16',gr(12,16),'bolt',gr(12,7),'150/16',gr(150,16),'bolt',gr(150,7));
console.log('streak at 6.5 m: world bearings of x,z', [0.1,.83,1.52,2.4,3.1,3.98,4.71,5.45].map(a=>((90-a*57.2958+360)%360).toFixed(0)+' ship '+((90-a*57.2958-20.05+720)%360).toFixed(0)).join(' | '));
