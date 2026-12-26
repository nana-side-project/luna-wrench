process.argv[2]='/home/user/luna-wrench/art/pending/rocket/rocket.glb';process.argv[3]='x';
const {load,comps}=await import('./plan_parts.mjs');
for(const c of comps(load('Rocket_Hull')).filter(c=>c.y0>4.9&&c.y1<10&&c.y1-c.y0>.9&&c.n>8).sort((a,b)=>a.y0-b.y0||a.a0-b.a0))console.log('n',c.n,'az',c.a0.toFixed(0),c.a1.toFixed(0),'y',c.y0.toFixed(2),c.y1.toFixed(2),'r',c.rn.toFixed(2),c.rm.toFixed(2));
