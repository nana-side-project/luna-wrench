const FB={amber:.22,bars:.09,set:'M1'};
const wave=(a,w)=>`hand('Yui',{p:[1.30+${a}*.0035*-0,1.47,.04+${a}*-.0045],dir:[-.12,1,-.16+${a}*.022],back:[-1,-.1,.1],curl:[.1,.12,.1,.16,.22],spread:1,elbow:[18,${a},0],wrist:[0,0,${w}]});pt([1.75,1.85,.45],0xffd0a0,.75,2.2);`;
const H=`placeBolt(V(.95,.98,-.55),0,{});`;
// lying on the table: his body on his back, feet to the window (-z)
const LIE=(lid)=>`bolt.visible=true;placeBolt(V(0,0,0),0,{eyes:'off',L:[.62,.60,.10,.3],R:[-.62,.60,.10,.3]});const m=new THREE.Matrix4().makeRotationY(Math.PI).multiply(new THREE.Matrix4().makeRotationX(-Math.PI/2));bolt.quaternion.setFromRotationMatrix(m);bolt.position.set(.95,.98,-.55).add(V(0,-1.03,0).applyQuaternion(bolt.quaternion));bolt.getObjectByName('Bolt_Head').scale.setScalar(1e-4);bolt.getObjectByName('Bolt_Antenna').scale.setScalar(1e-4);chest(${lid});const c=get('Cloth_Closed');c.scale.x=.545;const t=new THREE.Mesh(new THREE.BoxGeometry(1.5,.12,1.9),get('Workshop_Static').material);t.position.set(.95,.62,-.65);`;
export const shots={
 wave0:{...FB,pos:[1.8,1.63,0],at:[.6,1.5,.02],fov:58,show:['Cloth_Closed'],run:wave(0,0)},
 wave1:{...FB,pos:[1.8,1.63,0],at:[.6,1.5,.02],fov:58,show:['Cloth_Closed'],run:wave(14,8)},
 wave2:{...FB,pos:[1.8,1.63,0],at:[.6,1.5,.02],fov:58,show:['Cloth_Closed'],run:wave(-14,-8)},
 chestA:{...FB,pos:[.95,1.75,-.15],at:[.95,1.15,-.75],fov:60,show:[],glow:{Core_Live_Glow:1.2,Out_Ship_Window:7},run:LIE(-124)},
 chestB:{...FB,pos:[.95,1.75,-.15],at:[-.35,1.62,-3],fov:52,show:[],glow:{Core_Live_Glow:1.2,Out_Ship_Window:7},run:LIE(-20)},
 post0:{...FB,pos:[.62,1.02,1.72],at:[.10,1.0,2.66],fov:46,show:['Mark_7','Cloth_Closed'],run:"pt([.9,1.5,1.5],0xffcf9c,1.2,3);"},
 post1:{...FB,pos:[.62,1.80,1.72],at:[.10,1.78,2.66],fov:46,show:['Mark_7','Cloth_Closed'],run:"pt([.9,2.1,1.5],0xffcf9c,1.2,3);"},
 moon:{...FB,pos:[.95,1.42,-.62],at:[-1.35,1.62,-3],fov:60,show:['Cloth_Closed','Mark_7'],keyI:.55,run:`moon(0,[-10.4,9.0,-22],.95);const c=get('Cloth_Closed');c.scale.x=.40;c.position.x=.36;yui([.62,0,-2.30],180,{ArmL:[-104,0,34],ForearmL:[-12,0,0],Head:[-10,-24,0]});`},
 spot:{...FB,pos:[1.0,1.62,1.2],at:[-1.0,.25,-1.0],fov:62,show:['Cloth_Closed','Mark_7','Hand_Mirror'],keyI:.32,upI:.6,glow:{Desk_Lamp_Glow:3},run:`const h=hand('Yui',{p:[.20,1.28,.62],dir:[-.72,.22,.30],back:[.3,.5,.8],curl:[.5,.62,.64,.66,.70],elbow:[30,0,0]});hold('Hand_Mirror',h,[.0,-.03,.085],[0,90,0]);spot([-1.75,1.15,-1.05],[-.35,0,-.35],0xffe0b0,420,.085,.25);`},
 dark:{...FB,pos:[1.2,1.70,.1],at:[-.4,.45,-.3],fov:64,light:'dark',exp:1.5,show:['Cloth_Closed','Mark_7'],run:`spot([1.2,1.95,.1],[-.5,0,-.35],0xfff0d8,110,.36,.5);beam([1.2,1.95,.1],[-.5,0,-.35],.34,.05);hand('Yui',{p:[.35,1.30,-.35],dir:[.1,.9,-.2],back:[-.8,.2,.5],curl:.15});`},
 wrench:{...FB,pos:[1.85,1.5,0],at:[1,1.16,.03],fov:50,show:['Cloth_Closed','Mark_7','Wrench'],keyI:.45,run:`const w=get('Wrench');w.position.set(1.36,1.13,-.06);w.quaternion.setFromUnitVectors(V(0,0,1),V(-.45,.10,.75).normalize());handOn('Wrench',[0,-.004,.30],'Yui',{dir:[.86,.12,.50],back:[0,-1,.15],curl:[.45,.62,.64,.66,.70],elbow:[72,0,0]});pt([1.7,1.75,.5],0xffd0a0,.9,3);`},
 heap:{pos:[-6,.5,-12],at:[-6.4,3.2,-19],fov:58,set:'M1',light:'dark',exp:1.8,bars:.09,amber:.22,show:['Lantern'],glow:{Lantern_Glow:9},run:`const w=get('Lantern');w.position.set(-6.75,.95,-13.3);pt([-6.7,1.2,-13.2],0xffa050,3,4);hand('Yui',{p:[-5.75,.95,-12.9],dir:[-.05,-.45,.9],back:[.1,.9,.35],curl:.55});`},
};
