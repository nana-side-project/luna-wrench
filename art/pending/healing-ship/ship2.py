# blender -b -P ship.py -- out=dir mode=tex|clay stages=0,1,2 views=front,... res=1 [spp=16]
import bpy,math,sys,os,random
from mathutils import Matrix as Mx, Vector as V, Quaternion
from collections import defaultdict
A=dict(q.split('=',1) for q in sys.argv[sys.argv.index('--')+1:])
OUT=A.get('out','.');MODE=A.get('mode','tex');SPP=int(A.get('spp',12));os.makedirs(OUT,exist_ok=True)
LEAN=float(A.get('lean',10));T=Mx.Translation;R=lambda a,ax:Mx.Rotation(math.radians(a),4,ax)
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath='/home/user/luna-wrench/art/pending/rocket/rocket.glb')
D=bpy.data.objects
pol=lambda a,r,z:V((r*math.sin(math.radians(a)),-r*math.cos(math.radians(a)),z))
wrap=lambda a:(a+180)%360-180
def rad(z):
    if z<4.6:return 1.86+(4.6-z)*.045
    u=min(1,(z-4.6)/7);return max(.02,1.86*(1-u**1.5)**.75)
SHIP=T((0,0,-.5))@Mx.Rotation(.06,4,'X')@Mx.Rotation(.2,4,'Y')
soil=lambda r:.03*min(r,4.4)**2-.02
WOUNDS=[(82,130,6.11,7.52),(72,144,8.83,9.92),(-76,-31,6.11,7.52),(-174,-124,6.11,7.52),(0,72,8.83,9.92),(-144,-72,8.83,9.92)]
SKIP=set(A.get('nowound','').split(','))
def isw(a0,a1,z0,z1):
    for i,(b0,b1,c0,c1) in enumerate(WOUNDS):
        if str(i) not in SKIP and abs(z0-c0)<.03 and abs(z1-c1)<.03 and abs(wrap((a0+a1)/2-(b0+b1)/2))<8:return i
    return -1
def grp(name,k): return 'P_%s_%s'%(k,name)
made=defaultdict(list)
def split(name,classify):
    o=D[name];me=o.data;M=o.matrix_world.copy();P=[M@v.co for v in me.vertices];par=list(range(len(P)))
    def f(i):
        while par[i]!=i:par[i]=par[par[i]];i=par[i]
        return i
    seen={}
    for i,p in enumerate(P):par[i]=f(seen.setdefault((round(p.x,3),round(p.y,3),round(p.z,3)),i))
    for e in me.polygons:
        a=f(e.vertices[0])
        for v in e.vertices[1:]:par[f(v)]=a
    G=defaultdict(list)
    for e in me.polygons:G[f(e.vertices[0])].append(e.index)
    cls=defaultdict(set)
    for k,fs in G.items():
        q=[P[v] for v in {v for e in fs for v in me.polygons[e].vertices}];c=sum(q,V())/len(q);m=math.degrees(math.atan2(c.x,-c.y));d=[wrap(math.degrees(math.atan2(p.x,-p.y))-m) for p in q]
        cls[classify(c,m,m+min(d),m+max(d),min(p.z for p in q),max(p.z for p in q),math.hypot(c.x,c.y),max(math.hypot(p.x,p.y) for p in q))].update(fs)
    import bmesh
    for k,fs in cls.items():
        n=o.copy();n.data=me.copy();n.name=grp(name,k);bpy.context.collection.objects.link(n);n.parent=None;n.matrix_world=M
        b=bmesh.new();b.from_mesh(n.data);b.faces.ensure_lookup_table();bmesh.ops.delete(b,geom=[x for x in b.faces if x.index not in fs],context='FACES');b.to_mesh(n.data);b.free()
        made[k].append((n,M));print(name,k,len(fs))
    o.hide_render=True
def ch(c,m,a0,a1,z0,z1,cr,rm):
    if z0>9.9 and z1<12.1:return 'nose'
    for l in (-42,110,222):
        if abs(wrap(m-l))<7 and z0>3.78 and z1<7.4 and rm>rad((z0+z1)/2)+.06:return 'fin%d'%l
    w=isw(a0,a1,z0,z1)
    return 'w%d'%w if w>=0 else 'hull'
def cm(c,m,a0,a1,z0,z1,cr,rm):
    if abs(wrap(m))<17 and z1<1.45 and z0>.6 and 1.2<cr<1.62:return 'term'
    if abs(wrap(m-110))<17 and z1<3.45 and cr>1.72:return 'foot' if (z1<1.9 and cr>2.0 and z0<1.5 and z1-z0<.75) else 'leg'
    return 'mech'
split('Rocket_Hull',ch);split('Rocket_Mech',cm)
# ---- materials
def mat(n,c,ro=.7,me=0,em=None):
    m=bpy.data.materials.new(n);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF'];b.inputs['Base Color'].default_value=(*c,1);b.inputs['Roughness'].default_value=ro;b.inputs['Metallic'].default_value=me
    if em:b.inputs['Emission Color'].default_value=(*em[0],1);b.inputs['Emission Strength'].default_value=em[1]
    return m
DARK=mat('dark',(.008,.008,.01),1);RIB=mat('rib',(.33,.30,.26),.5,.3);IRON=[mat('iron%d'%i,c,.55,.5) for i,c in enumerate([(.150,.100,.075),(.195,.135,.10),(.125,.090,.072)])]
SOIL=mat('soil',(.19,.175,.155),1);AMB=mat('amb',(0,0,0),1,0,((1,.4,.1),9));RED=mat('red',(0,0,0),1,0,((1,.06,.03),12));OFF=mat('off',(.02,.02,.025),.3);RUB=mat('rub',(.02,.02,.022),.6);CLAY=mat('clay',(.45,.45,.45),.8);BOLT=mat('bolt',(.5,.18,.04),.6)
def mesh(n,vs,fs,m):
    me=bpy.data.meshes.new(n);me.from_pydata(vs,[],fs);o=bpy.data.objects.new(n,me);me.materials.append(m);bpy.context.collection.objects.link(o);return o
def patch(a0,a1,z0,z1,off,m,n=6,t=.03):
    vs=[];fs=[]
    for d in (0,-t):
        for i in range(n+1):
            for z in (z0,z1):
                r=rad(z)+off+d;vs.append(pol(a0+(a1-a0)*i/n,r,z))
    k=2*(n+1)
    for i in range(n):fs+=[(2*i,2*i+2,2*i+3,2*i+1),(k+2*i,k+2*i+1,k+2*i+3,k+2*i+2),(2*i,k+2*i,k+2*i+2,2*i+2),(2*i+1,2*i+3,k+2*i+3,k+2*i+1)]
    fs+=[(0,1,k+1,k),(k-2,2*k-2,2*k-1,k-1)]
    return mesh('p',vs,fs,m)
def tube(pts,r,m,n=6):
    c=bpy.data.curves.new('t','CURVE');c.dimensions='3D';c.bevel_depth=r;c.bevel_resolution=1;s=c.splines.new('BEZIER');s.bezier_points.add(len(pts)-1)
    for p,q in zip(s.bezier_points,pts):p.co=q;p.handle_left_type=p.handle_right_type='AUTO'
    o=bpy.data.objects.new('t',c);c.materials.append(m);bpy.context.collection.objects.link(o);return o
wound=[];plates=[]
for hz in (34,148,270):
    q=B0=None
    from mathutils import Matrix
    n=pol(hz,1,.093).normalized()
    for rr_,mm,off in ((.30,RIB,.03),(.25,DARK,.045)):
        bpy.ops.mesh.primitive_cylinder_add(radius=rr_,depth=.03,vertices=28);o=bpy.context.object;o.data.materials.append(mm)
        o.data.transform(Matrix.Translation(pol(hz,rad(4.54)+off,4.54))@n.to_track_quat('Z','Y').to_matrix().to_4x4());wound.append(o)
for i,(a0,a1,z0,z1) in enumerate(WOUNDS):
    if str(i) in SKIP:continue
    wound.append(patch(a0,a1,z0,z1,-.05,DARK,8,.01))
    for t in (.18,.5,.82):wound.append(patch(a0+(a1-a0)*t-1.1,a0+(a1-a0)*t+1.1,z0,z1,-.01,RIB,1,.03))
    wound.append(patch(a0,a1,(z0+z1)/2-.03,(z0+z1)/2+.03,-.018,RIB,8,.03))
    rr=random.Random(i);am=a0+(a1-a0)*(.5+rr.uniform(-.07,.07));zm=z0+(z1-z0)*(.5+rr.uniform(-.06,.06))
    for j,(b0,b1,c0,c1) in enumerate([(a0,am,z0,zm),(am,a1,z0,zm),(a0,am,zm,z1),(am,a1,zm,z1)]):plates.append((i,j,patch(b0+.4,b1-.4,c0+.012,c1-.012,.022+.008*((i+j)%2),IRON[(i*2+j)%3],5)))
# nose: dark stump and underside, cables
NZ=9.93
def disc(z,r,m):
    n=24;return mesh('d',[pol(i*360/n,r,z) for i in range(n)],[tuple(range(n))],m)
stump=[disc(NZ+.0,rad(NZ)-.03,DARK),disc(NZ+.012,.30,RIB)]+[tube([pol(a,.5,NZ),pol(a,.5,NZ+.25+.1*(a%3))],.03,RIB) for a in (10,80,150,230,300)]
under=disc(NZ+.02,rad(NZ)-.03,DARK);nosehid=[]
hid=[];hid2=[];CHR=mat('chr',(.6,.6,.6),.25,1)
soilO=None
def ground():
    vs=[];fs=[];n=72;rs=[0,.6,1.2,1.8,2.4,3,3.6,4.2,5,6.5,9,14,25,60,300]
    rr=random.Random(3)
    for r in rs:
        for i in range(n):vs.append(pol(i*360/n,max(r,.001),soil(r)+rr.uniform(-1,1)*(.02 if r<10 else .1 if r<100 else 0)))
    for j in range(len(rs)-1):
        for i in range(n):fs.append((j*n+i,j*n+(i+1)%n,(j+1)*n+(i+1)%n,(j+1)*n+i))
    o=mesh('ground',vs,fs,SOIL)
    for f in o.data.polygons:f.use_smooth=True
    if o.data.polygons[0].normal.z<0:o.data.flip_normals()
ground()
bolt=[]
before=set(D)
bpy.ops.import_scene.gltf(filepath='/home/user/luna-wrench/src/assets/models/bolt.glb')
new=[o for o in D if o not in before];BR=bpy.data.objects.new('BoltRoot',None);bpy.context.collection.objects.link(BR)
for o in new:
    if o.parent is None:o.parent=BR
bolt.append((BR,Mx()))
# soil texture
im=bpy.data.images.load('/home/user/luna-wrench/src/assets/textures/regolith_mid.jpg');nt=SOIL.node_tree;tc=nt.nodes.new('ShaderNodeTexCoord');mp=nt.nodes.new('ShaderNodeMapping');mp.inputs['Scale'].default_value=(.16,.16,.16);ti=nt.nodes.new('ShaderNodeTexImage');ti.image=im
nt.links.new(tc.outputs['Object'],mp.inputs[0]);nt.links.new(mp.outputs[0],ti.inputs[0]);bw=nt.nodes.new('ShaderNodeRGBToBW');nt.links.new(ti.outputs[0],bw.inputs[0]);bp_=nt.nodes.new('ShaderNodeBump');bp_.inputs['Strength'].default_value=.5;bp_.inputs['Distance'].default_value=.12;nt.links.new(bw.outputs[0],bp_.inputs['Height']);nt.links.new(bp_.outputs[0],nt.nodes['Principled BSDF'].inputs['Normal'])
beacon=None
bpy.ops.mesh.primitive_uv_sphere_add(radius=.13,segments=12,ring_count=8);beacon=bpy.context.object
panes=[]
for i in range(12):
    a=15+30*i;panes.append(patch(a-5.4,a+5.4,8.30,8.58,.06,OFF,1,.01))
term=mesh('scr',[(-.25,-1.485,.82),(.25,-1.485,.82),(.25,-1.485,1.18),(-.25,-1.485,1.18)],[(0,1,2,3)],AMB)
porth=mesh('port',[(.33*math.cos(i*.2618),-1.56,7+.33*math.sin(i*.2618)) for i in range(24)],[tuple(range(24))],AMB)
reps={n:[o for o in D if o.name.startswith('Repair_%d'%n) and o.type=='MESH'] for n in range(1,5)}
REST={}
for o in list(D):
    if o.name in ('Hole_Ember','Wires_Torn','Crew_Door_Mesh') or o.name.startswith('Repair_') and o.type=='MESH':REST[o.name]=o.matrix_world.copy()
for o in D:
    if o.name in ('Rocket_Hull.002','Rocket_Mech.001','Far_Hull','Far_Mech','Name_Tail','Name_Tail_Dust'):o.hide_render=True
for k,m in REST.items():D[k].parent=None
orig={}
def tone(st):
    """dust over the paint: 1 all grey .. 0 clean"""
    k=[.72,.62,.5,.38,.0,.0][st]
    for m in bpy.data.materials:
        if m.name.startswith('Rocket_Hull') and m.use_nodes:
            nt=m.node_tree;b=next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED');mx=nt.nodes.get('dust')
            if not mx:
                mx=nt.nodes.new('ShaderNodeMix');mx.name='dust';mx.data_type='RGBA';l=b.inputs['Base Color'].links[0];src=l.from_socket;nt.links.new(src,mx.inputs[6]);mx.inputs[7].default_value=(.16,.145,.125,1);nt.links.new(mx.outputs[2],b.inputs['Base Color'])
            mx.inputs[0].default_value=k if A.get('dust','1')=='1' else 0
FLOP=(float(A.get('flop',104)),float(A.get('flopaz',75)));LIMP=int(A.get('limp',222));TORN=110
FINAT=[float(x) for x in A.get('fin','227,6.5').split(',')]
UPS=1
def lay(st):
    """st: 0..4 of chapter 1, 5 the ship at the end"""
    tone(min(st,5))
    th=LEAN if st==0 else 0
    p,q=pol(-42,2.47,.18),pol(222,2.45,.18);ax=(p-q).normalized()
    B=T(p)@Mx.Rotation(math.radians(th),4,ax)@T(-p)@SHIP
    global UPS
    UPS=1 if (Mx.Rotation(.2,4,ax)@V((3,0,0))).z<0 else -1
    if (T(p)@Mx.Rotation(math.radians(th),4,ax)@T(-p)@V((3,0,0))).z>0 and th:B=T(p)@Mx.Rotation(math.radians(-th),4,ax)@T(-p)@SHIP
    if st==5:B=T(p)@Mx.Rotation(math.radians(-UPS*11.5),4,ax)@T(-p)@SHIP
    I={o.name:False for o in D}
    def put(k,M):
        for o,m in made.get(k,[]):o.matrix_world=M@m
    put('hull',B);put('mech',B);TM=B@T((0,0,.28 if st==0 else 0));put('term',TM)
    # low leg
    if st==0:
        sh=pol(110,1.75,3.45);t=pol(20,1,0);best=None
        for d in range(0,900):
            a=d/10;Q=B@T(sh)@Mx.Rotation(math.radians(a),4,t)@T(-sh);an=Q@pol(110,2.42,1.3)
            if an.z>=soil(math.hypot(an.x,an.y))+.36:best=(a,Q,an);break
        if best is None:raise SystemExit('no splay')
        a,Q,an=best;print('splay',a,'ankle r',round(math.hypot(an.x,an.y),2),'az',round(math.degrees(math.atan2(an.x,-an.y))))
        put('leg',Q);w0=SHIP@pol(110,2.42,1.3);put('foot',T(an)@R(-6,'Y')@T(-w0)@SHIP)
    elif st==5:
        a,b=pol(110,1.75,3.45),pol(110,2.42,1.3);d=(b-a).normalized();z=B@b;dl=0
        while (B@(b+d*dl)).z>soil(3.0)+.42:dl+=.01
        print('leg grows',round(dl,2));put('leg',B)
        for o,m in made['leg']:o.matrix_world=B@m
        put('foot',B@T(d*dl));hid2.append(tube([B@(b-d*.5),B@(b+d*dl)],.15,CHR,10));hid2.append(tube([B@(b-d*.55),B@(b-d*.15)],.19,RIB,10))
    else:put('leg',B);put('foot',B)
    # fins
    for l in (-42,110,222):
        k='fin%d'%l
        if l==TORN and st<2:
            # stands in the soil on its broken root like a shark's fin
            f=pol(FINAT[0],FINAT[1],0);put(k,T(f)@R(float(A.get('finturn',55)),'Z')@R(float(A.get('fintilt',14)),'Y')@R(180,'X')@T(-pol(110,1.75,7.0))) 
        elif l==-42 and st<2:
            f=pol(317,5.5,0);f.z=soil(5.5)+.16;put(k,T(f)@R(20,'Z')@R(7,'Y')@R(90,'X')@R(42,'Z')@T(-pol(-42,1.85,5.4)))
        elif l==LIMP and st<4:
            h=pol(l,rad(6.9),6.9);n=pol(l,1,0);tt=pol(l+90,1,0);put(k,B@T(h)@Mx.Rotation(math.radians(float(A.get('limpout',26))),4,-tt)@Mx.Rotation(math.radians(float(A.get('limpskew',30))),4,n)@T(-h))
        else:put(k,B)
    # nose
    h=pol(FLOP[1],rad(NZ)+.05,NZ+.02);t=pol(FLOP[1]+90,1,0)
    N=B@T(h)@Mx.Rotation(math.radians(FLOP[0]),4,t)@T(-h) if st<3 else B
    put('nose',N);under.matrix_world=N;beacon.matrix_world=N@T((0,0,12));beacon.data.materials.clear();beacon.data.materials.append(RED if st==0 else AMB)
    for o in stump:o.matrix_world=B;o.hide_render=st>=3
    for o in hid[:]:bpy.data.objects.remove(o);hid.remove(o)
    if st<3:
        for a in (-20,150,250):hid.append(tube([B@pol(a,.5,NZ),B@pol(a,.55,NZ+.5),N@pol(a,.4,NZ-.25),N@pol(a,.45,NZ+.05)],.028,RUB))
    if st<3:
        k=B@pol(FLOP[1],rad(NZ)-.12,NZ-.03);hid.append(tube([k,B@h,N@pol(FLOP[1],rad(NZ)-.12,NZ+.1)],.05,RIB))
    for i in range(len(WOUNDS)):put('w%d'%i,B)
    for o,_ in [x for i in range(len(WOUNDS)) for x in made.get('w%d'%i,[])]:o.hide_render=True
    for o in wound:o.matrix_world=B
    have=int(A['plates']) if 'plates' in A else [0,4,8,11,14,99][st]
    order=[(0,0),(0,1),(0,2),(0,3),(1,0),(1,1),(2,0),(3,0),(4,0),(1,2),(5,0),(2,1),(3,1),(1,3)]
    for i,j,o in plates:o.matrix_world=B;o.hide_render=not(have>20 or (i,j) in order[:have])
    lit=[(),(0,4,8) if A.get('three')=='1' else (0,2,4,6,8,10),(0,2,3,4,6,7,8,10,11),range(12),range(12),range(12)][st]
    for i,o in enumerate(panes):o.matrix_world=B;o.data.materials[0]=AMB if i in lit else OFF
    term.matrix_world=TM;porth.matrix_world=B;porth.data.materials[0]=OFF if st==0 else AMB
    for k,m in REST.items():D[k].matrix_world=B@m
    for n,os_ in reps.items():
        for o in os_:o.hide_render=n>min(st,4)
    D['Wires_Torn'].hide_render=st>=4;D['Hole_Ember'].hide_render=st>=4
    ba=float(A.get('boltaz',-28));br=float(A.get('boltr',6.2));bp=pol(ba,br,soil(br))
    for o,m in bolt:o.matrix_world=T(bp)@R(ba+180+float(A.get('boltturn',0)),'Z')@m
sc=bpy.context.scene;sc.render.engine='CYCLES';sc.cycles.samples=SPP;sc.cycles.use_denoising=True;sc.cycles.max_bounces=3;sc.render.threads_mode='FIXED';sc.render.threads=3
sc.view_settings.view_transform='AgX';sc.view_settings.exposure=float(A.get('exp',1.0));sc.view_settings.look='AgX - Medium High Contrast';w=bpy.data.worlds.new('w');sc.world=w;w.use_nodes=True;w.node_tree.nodes['Background'].inputs[0].default_value=(.03,.045,.09,1);w.node_tree.nodes['Background'].inputs[1].default_value=float(A.get('sky',.55))
nt=w.node_tree;bg2=nt.nodes.new('ShaderNodeBackground');bg2.inputs[0].default_value=(.0009,.0014,.0045,1);mxs=nt.nodes.new('ShaderNodeMixShader');lp=nt.nodes.new('ShaderNodeLightPath');nt.links.new(lp.outputs['Is Camera Ray'],mxs.inputs[0]);nt.links.new(nt.nodes['Background'].outputs[0],mxs.inputs[1]);nt.links.new(bg2.outputs[0],mxs.inputs[2]);nt.links.new(mxs.outputs[0],nt.nodes['World Output'].inputs[0])
su=bpy.data.lights.new('s','SUN');su.energy=6;su.angle=.009;su.color=(1,.8,.58);so=bpy.data.objects.new('s',su);bpy.context.collection.objects.link(so)
def dirv(a,e):return pol(a,math.cos(math.radians(e)),math.sin(math.radians(e)))
so.rotation_euler=dirv(float(A.get('sunaz',70)),float(A.get('sunel',7))).to_track_quat('Z','Y').to_euler()
ca=bpy.data.cameras.new('c');co=bpy.data.objects.new('c',ca);bpy.context.collection.objects.link(co);sc.camera=co
VIEWS={'line':(139,14.5,2.5,4.9),'fw':(147,11.5,1.4,4.9),'h1':(12,16,2.0,4.9),'arr22':(145,21,2.4,5.0),'arr44':(145,44,1.9,5.2),'arr30':(145,30,1.9,5.2),'arr11':(145,11.5,1.3,5.4),'bench14':(141,13,1.8,4.6),'heal15':(15,17,2.2,5.0),'heal150':(150,17,2.2,5.0),'open30':(240,30,1.9,5.2),'open11':(236,11.5,1.3,5.4),'front30':(15,30,1.9,5.2),'east30':(75,30,1.9,5.2),'back30':(170,30,1.9,5.2),'west30':(285,30,1.9,5.2),'front12':(22,12.5,1.9,5),'back12':(160,12.5,1.9,5),'near7':(18,7.5,1.8,3.2),'east12':(95,13,1.9,4.8)}
if MODE=='clay':bpy.context.view_layer.material_override=CLAY
W_,H_=int(A.get('w',300)),int(A.get('h',390))
for st in [int(x) for x in A.get('stages','0,1,2,3,4,5').split(',')]:
    lay(st)
    for vn in A.get('views','front30').split(','):
        az,r,h,look=VIEWS[vn];p=pol(az,r,h);co.location=p;co.rotation_euler=(V((0,0,look))-p).to_track_quat('-Z','Y').to_euler()
        # fov 55 vertical on a phone's 390 px high picture; at 30 m a strip out of its middle, twice as dense
        far=r>20 and A.get('wide','0')=='0';ca.sensor_fit='VERTICAL';vf=float(A.get('fov',55))
        ca.angle=2*math.atan(math.tan(math.radians(vf/2))*(.5 if far else 1));sc.render.resolution_x=W_;sc.render.resolution_y=H_
        sc.render.filepath='%s/%s_s%d.png'%(OUT,vn,st);bpy.ops.render.render(write_still=True)
