export default (s)=>{const l=Math.hypot(s.x,s.z),ux=s.x/l,uz=s.z/l,at=(d,side)=>[s.x+ux*d-uz*side,s.z+uz*d+ux*side],f=Math.atan2(-s.x,-s.z);
 const o=(n,d,side,h,look,lh,lside=0)=>{const a=at(d,side),b=at(look,lside);return {bolt:[s.x,s.z],face:f,pos:[a[0],h,a[1]],look:[b[0],lh,b[1]]}};
 return {OV1:o(0,17,-6,15,-24,-3,3),OV2:o(0,30,-10,26,-20,-2),
 C0:{bolt:[-3,9],sun:'p3',pos:[-13,11,27],look:[2.5,8.2,-10],face:2.9}}};
