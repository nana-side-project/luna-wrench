// d: where the nose points; the ship keeps this course in every shot, so that the same picture can come back turned a little further
export default {
 O1(K){const{V,D}=K,ALL=[...Array(12).keys()];K.clean();K.win(ALL,1);K.plume.visible=true;K.plume.scale.set(.75,.5,.75);
  const d=V(.93,.20,-.30).normalize(),q=new K.THREE.Quaternion().setFromUnitVectors(V(0,1,0),d);K.ship.position.set(0,0,0);K.ship.quaternion.copy(q).multiply(new K.THREE.Quaternion().setFromAxisAngle(V(0,1,0),-40*D));
  K.moon.position.set(120,-3290,-500);K.look(V(4,17,35),V(6.5,-1.8,0),40,-7);K.bars(0);K.sub();K.gm.uniforms.uAmber.value=0},
 O2(K){const{V,D}=K;K.clean();K.win([],1);K.puff(V(.95,7.2,1.3),V(.6,0,.8).normalize(),14,4,.10);const d=V(.45,.80,.40).normalize(),q=new K.THREE.Quaternion().setFromUnitVectors(V(0,1,0),d);K.ship.position.set(0,0,0);K.ship.quaternion.copy(q);
  K.moon.position.set(-700,-3080,-900);K.look(V(-8,30,42),V(4,-4.5,0),40,9);K.bars(0);K.sub('ショウトツ マデ……ザザッ……','ship');K.gm.uniforms.uAmber.value=0},
 B0(K){const{V,D}=K,ALL=[...Array(12).keys()];K.clean();K.win(ALL,1);
  const d=V(.93,.20,-.30).normalize(),q=new K.THREE.Quaternion().setFromUnitVectors(V(0,1,0),d);K.ship.position.set(0,0,0);K.ship.quaternion.copy(q).multiply(new K.THREE.Quaternion().setFromAxisAngle(V(0,1,0),-40*D));
  K.moon.position.set(120,-3300,-500);K.look(V(-2,8,33),V(9.5,1.6,0),40,-5);K.sky(K.earth,K.ndc(.52,-.02),.075);K.bars(.09);K.sub();K.gm.uniforms.uAmber.value=.3},
 ...Object.fromEntries([['B1a',0],['B1b',.55]].map(([n,t])=>[n,new Function('K',`const{V,D}=K,ALL=[...Array(12).keys()],t=${t};K.clean();K.win(ALL,1);
  const d=V(.93,.20,-.30).normalize(),q=new K.THREE.Quaternion().setFromUnitVectors(V(0,1,0),d);K.ship.position.set(0,0,0);K.ship.quaternion.copy(q).multiply(new K.THREE.Quaternion().setFromAxisAngle(V(0,1,0),(+(globalThis.ROLL||-141)+t*4)*D));if(t)K.ship.rotateZ(1.5*D);K.ship.updateMatrixWorld(true);
  K.moon.position.set(120,-3290,-500);K.look(V(-3.6,2.0,11.2),V(-2.6,-.35,0),40,-4);
  const L=V(-.05,1.5,-1.95),w=K.body.localToWorld(L.clone()),o=V(.12,.05,1).normalize();
  K.vis('Hole_Ember',!!t);K.vis('Wires_Torn',!!t);K.dust.forEach(s=>s.material.opacity=0);K.vis('Repair_4',false);K.patch.visible=!t;
  K.stone.visible=true;K.stone.scale.setScalar(.26/K.sr.radius);K.stone.rotation.set(1,2,.5);
  if(!t)K.stone.position.copy(w).add(V(-1.25,.75,2.6));else{K.stone.position.copy(w).add(V(.5,-1.75,1.6));K.stone.scale.multiplyScalar(.7);const l=K.ship.worldToLocal(w.clone().addScaledVector(o,.1)),lo=o.clone().applyQuaternion(K.ship.quaternion.clone().invert());K.chips.visible=true;K.dust.forEach(s=>s.visible=true);K.burst(l,lo,t*2.4)}
  K.bars(.09);K.sub();K.gm.uniforms.uAmber.value=.3`)])),
 B3(K){const{V,D}=K;K.clean();K.puff(V(.95,7.2,1.3),V(.75,.1,.66).normalize(),30,7,.30);const d=V(-.25,.93,.30).normalize(),q=new K.THREE.Quaternion().setFromUnitVectors(V(0,1,0),d);K.ship.position.set(0,0,0);K.ship.quaternion.copy(q).multiply(new K.THREE.Quaternion().setFromAxisAngle(V(0,1,0),-10*D));
  K.moon.position.set(120,-3240,-500);K.look(V(-5,4,21),V(1.5,1.6,0),40,6);K.win(K.facing(3),1);K.port.visible=false;K.bars(.09);K.sub();K.gm.uniforms.uAmber.value=.3},
}
