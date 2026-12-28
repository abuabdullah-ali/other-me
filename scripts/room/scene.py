"""Draws the room once for one white light and one stage of the furniture.

    scene.py out.exr <stage> <layer> <scale %> <samples> <threads> [half]

stage  0 has everything, 5 only the suitcase, "blank" is a wall without its window
layer  sky, far (the other window), sun0 to sun3, lamp; a final f means the light on the far side
half   draws only the left half; the page mirrors it for the right one
"""
import os, sys
out,stage,layer,scale,samp,thr=sys.argv[1],sys.argv[2],sys.argv[3],int(sys.argv[4]),int(sys.argv[5]),int(sys.argv[6])
from common import *
S=reset(1920,1080,samp,scale);S.render.threads=thr;S.render.film_transparent=True
blank=stage=='blank';stage=0 if blank else int(stage)
W,D,H=9.4,6.6,3.75
def noisebump(m,sc,st,d=.01):
    n=m.node_tree;b=n.nodes['Principled BSDF'];t=n.nodes.new('ShaderNodeTexNoise');t.inputs['Scale'].default_value=sc;t.inputs['Detail'].default_value=8
    u=n.nodes.new('ShaderNodeBump');u.inputs['Strength'].default_value=st;u.inputs['Distance'].default_value=d;n.links.new(t.outputs[0],u.inputs['Height']);n.links.new(u.outputs[0],b.inputs['Normal'])
wall=mat('wall',(.50,.46,.40),.85);noisebump(wall,7,.3)
fl=mat('floor',(.2,.1,.05),.28);n=fl.node_tree;b=n.nodes['Principled BSDF']
g=n.nodes.new('ShaderNodeTexCoord');ab=n.nodes.new('ShaderNodeMapping');ab.inputs['Rotation'].default_value=(0,0,math.pi/2);n.links.new(g.outputs['Object'],ab.inputs[0])
br=n.nodes.new('ShaderNodeTexBrick');br.inputs['Scale'].default_value=1;br.inputs['Brick Width'].default_value=1.9;br.inputs['Row Height'].default_value=.17;br.inputs['Mortar Size'].default_value=.0022
br.inputs['Color1'].default_value=(.27,.135,.062,1);br.inputs['Color2'].default_value=(.13,.06,.027,1);br.inputs['Mortar'].default_value=(.012,.006,.003,1);n.links.new(ab.outputs[0],br.inputs[0])
mg=n.nodes.new('ShaderNodeMapping');mg.inputs['Scale'].default_value=(26,1.0,1);n.links.new(g.outputs['Object'],mg.inputs[0])
ns=n.nodes.new('ShaderNodeTexNoise');ns.inputs['Scale'].default_value=2.4;ns.inputs['Detail'].default_value=8;ns.inputs['Distortion'].default_value=.6;n.links.new(mg.outputs[0],ns.inputs[0])
mx=n.nodes.new('ShaderNodeMix');mx.data_type='RGBA';mx.blend_type='MULTIPLY';mx.inputs[0].default_value=.6;n.links.new(br.outputs[0],mx.inputs[6])
rp=n.nodes.new('ShaderNodeValToRGB');e=rp.color_ramp.elements;e[0].position=.32;e[0].color=(.4,.37,.34,1);e[1].position=.68;e[1].color=(1.4,1.36,1.3,1);n.links.new(ns.outputs[0],rp.inputs[0]);n.links.new(rp.outputs[0],mx.inputs[7]);n.links.new(mx.outputs[2],b.inputs['Base Color'])
rr=n.nodes.new('ShaderNodeMapRange');rr.inputs[3].default_value=.16;rr.inputs[4].default_value=.36;n.links.new(ns.outputs[0],rr.inputs[0]);n.links.new(rr.outputs[0],b.inputs['Roughness'])
bu=n.nodes.new('ShaderNodeBump');bu.inputs['Strength'].default_value=.4;bu.inputs['Distance'].default_value=.004;bu.invert=True;n.links.new(br.outputs[1],bu.inputs['Height']);n.links.new(bu.outputs[0],b.inputs['Normal'])
box('floor',(0,-D/2,-.05),(W,D+3,.1),fl);box('ceil',(0,-D/2,H+.05),(W+.4,D+5,.1),wall)
for s in(-1,1):box('side',(s*(W/2+.1),-D/2,H/2),(.2,D+5,H),wall)
box('behind',(0,-D-2.4,H/2),(W,.1,H),wall)
ww,wh,z0,cx,T=2.9,2.5,.36,2.42,.34
def wb(x0,x1,a,c):box('w',((x0+x1)/2,T/2,(a+c)/2),(x1-x0,T,c-a),wall)
trim=mat('trim',(.03,.028,.026),.35);skirt=mat('skirt',(.55,.52,.47),.5)
def window(x):
    for dx in(-ww/2,ww/2):box('f',(x+dx,.12,z0+wh/2),(.07,.12,wh),trim,.006)
    for dz in(0,wh):box('f',(x,.12,z0+dz),(ww+.07,.12,.07),trim,.006)
    for dx in(-ww/6,ww/6):box('f',(x+dx,.13,z0+wh/2),(.035,.07,wh),trim,.004)
    box('f',(x,.13,z0+wh*.76),(ww,.07,.035),trim,.004);box('sill',(x,-.05,z0-.02),(ww+.24,.36,.05),skirt,.012)
wb(-W/2,W/2,0,z0);wb(-W/2,W/2,z0+wh,H);wb(-cx+ww/2,cx-ww/2,z0,z0+wh)
for s in(-1,1):
    a,c=sorted((s*W/2,s*(cx+ww/2)));wb(a,c,z0,z0+wh)
    if blank and s<0:wb(-cx-ww/2,-cx+ww/2,z0,z0+wh)
    else:window(s*cx)
box('skirt',(0,-.015,.08),(W,.03,.16),skirt,.008)
for s in(-1,1):box('skirt',(s*(W/2-.015),-D/2,.08),(.03,D+4,.16),skirt,.008)
# things, all built for the left side and mirrored for the right one
from mathutils import Matrix
col=bpy.context.scene.collection
def mesh_group(objs,M):
    # bake into world space, mirrored copies included
    bpy.context.view_layer.update();dg=bpy.context.evaluated_depsgraph_get()
    for o in objs:
        if o.type!='MESH':continue
        me=bpy.data.meshes.new_from_object(o.evaluated_get(dg));mw=M@o.matrix_world
        for s in(1,-1):
            if s==1 and blank:continue
            m2=me.copy();m2.transform((Matrix.Scale(-1,4,(1,0,0)) if s<0 else Matrix.Identity(4))@mw)
            if s<0:
                m2.flip_normals()
                for i,mm in enumerate(m2.materials):
                    if mm and mm.name=='shade':m2.materials[i]=bpy.data.materials['shade2']
            col.objects.link(bpy.data.objects.new('m',m2))
    for o in objs:bpy.data.objects.remove(o)
def load(p,h,x,y,z,rz):
    a=set(bpy.data.objects);bpy.ops.import_scene.gltf(filepath=p);os=[o for o in bpy.data.objects if o not in a];bpy.context.view_layer.update()
    pts=[o.matrix_world@Vector(c) for o in os if o.type=='MESH' for c in o.bound_box];lo=[min(q[i] for q in pts) for i in range(3)];hi=[max(q[i] for q in pts) for i in range(3)];k=h/(hi[2]-lo[2])
    mesh_group(os,Matrix.Translation((x,y,z))@Matrix.Rotation(rz,4,'Z')@Matrix.Scale(k,4)@Matrix.Translation((-(lo[0]+hi[0])/2,-(lo[1]+hi[1])/2,-lo[2])))
def cyl(c,r,h,m,r2=None,seg=48,open_=False):
    r2=r if r2 is None else r2;v=[];f=[]
    for i in range(seg):
        a=2*math.pi*i/seg;v+=[(r*math.cos(a),r*math.sin(a),-h/2),(r2*math.cos(a),r2*math.sin(a),h/2)]
    for i in range(seg):
        j=(i+1)%seg;f.append((2*i,2*j,2*j+1,2*i+1))
    if not open_:f+=[tuple(2*i for i in reversed(range(seg))),tuple(2*i+1 for i in range(seg))]
    o=obj('cy',v,f,m);o.location=c
    for p in o.data.polygons:p.use_smooth=len(p.vertices)==4
    return o
leather=mat('leather',(.17,.05,.022),.36);noisebump(leather,60,.3);brass=mat('brass',(.75,.5,.2),.25,1);dk=mat('dk',(.03,.018,.012),.45);oak=mat('oak',(.30,.17,.085),.42)
G=os.path.join(os.path.dirname(os.path.abspath(__file__)),'models','')
# 5: suitcase, always there
Q=[box('c',(0,0,.32),(.82,.27,.58),leather,.045,5),box('l',(0,0,.32),(.835,.012,.595),dk,.004)]
for s in(-1,1):
    Q+=[box('st',(s*.24,0,.32),(.055,.285,.592),dk,.02),box('bk',(s*.24,-.148,.46),(.075,.012,.06),brass,.005),box('hh',(s*.09,0,.64),(.03,.035,.06),brass,.006)]
    for t in(-1,1):
        for u in(0,1):Q.append(box('cr',(s*.385,t*.11,.055+u*.53),(.07,.07,.07),dk,.02))
Q.append(box('h',(0,0,.675),(.23,.04,.03),dk,.013))
mesh_group(Q,Matrix.Translation((-3.0,-2.1,0))@Matrix.Rotation(.3,4,'Z')@Matrix.Scale(.92,4))
if stage<5:load(G+'SheenChair.glb',.95,-1.6,-1.7,0.012,-.5)
if stage<4: # floor lamp
    x,y=-3.62,-.62;sh=mat('shade',(.85,.74,.58),.8);s2=mat('shade2',(.85,.74,.58),.8);sh.node_tree.nodes['Principled BSDF'].inputs['Transmission Weight'].default_value=0
    if layer in('lamp','lampf'):
        sb=(sh if layer=='lamp' else s2).node_tree.nodes['Principled BSDF'];sb.inputs['Emission Color'].default_value=(1,.80,.55,1);sb.inputs['Emission Strength'].default_value=5
    mesh_group([cyl((x,y,.015),.17,.03,brass),cyl((x,y,.82),.012,1.6,brass),cyl((x,y,1.70),.27,.34,sh,.19,open_=True)],Matrix.Identity(4))
if stage<3:load(G+'DiffuseTransmissionPlant.glb',.98,-3.98,-1.25,0,.4)
if stage<2: # rug
    rug=mat('rug',(.62,.55,.44),.95);noisebump(rug,160,.9,.02);rb=mat('rugb',(.30,.07,.045),.95);noisebump(rb,160,.9,.02)
    q=[box('r',(0,0,.007),(2.5,1.75,.014),rug,.005)]
    for t in(-1,1):q+=[box('rb',(0,t*.74,.008),(2.5,.10,.015),rb,.003),box('rb',(0,t*.60,.008),(2.5,.03,.015),rb,.003)]
    mesh_group(q,Matrix.Translation((-1.75,-1.95,0))@Matrix.Rotation(.06,4,'Z'))
if stage<1: # table with flowers and books
    x,y=-.62,-1.35;q=[cyl((x,y,.50),.25,.028,oak),cyl((x,y,.25),.018,.48,dk),cyl((x,y,.012),.17,.02,dk)]
    zz=.515
    for i,(c,r) in enumerate((((.55,.10,.06),.1),((.10,.19,.24),-.15),((.75,.68,.55),.25))):
        o=box('bo',(0,0,0),(.25-.02*i,.17-.01*i,.032),mat('bk%d'%i,c,.6),.004);o.location=(x-.05,y-.05,zz+.016);o.rotation_euler=(0,0,r);zz+=.032;q.append(o)
    mesh_group(q,Matrix.Identity(4));load(G+'GlassVaseFlowers.glb',.42,x+.10,y+.07,.514,.3)
bpy.context.view_layer.update()
# light, always white: the page gives it its colour
def sunat(sx,az,el,e):
    l=bpy.data.lights.new('sun','SUN');l.energy=e;l.angle=.012;o=bpy.data.objects.new('sun',l);col.objects.link(o)
    a,b=math.radians(az),math.radians(el);d=Vector((math.sin(a)*math.cos(b),-math.cos(a)*math.cos(b),-math.sin(b)));o.rotation_euler=d.to_track_quat('-Z','Y').to_euler();return o
S.world.node_tree.nodes['Background'].inputs[1].default_value=0
if layer in('sky','far'):
    s=-1 if layer=='sky' else 1
    area((s*cx,.62,z0+wh/2),(s*cx,-4,.35),ww,100,(1,1,1),wh)
if layer.startswith('sun'):
    k=int(layer[3]);far=layer.endswith('f');az,el=[(-17,23),(-6,35),(6,36),(17,24)][k]
    # a shutter keeps the sun out of the other window
    q=1 if far else -1
    if far:az=-az
    sunat(0,az,el,5);box('shut',(-q*cx,.40,z0+wh/2),(ww+.3,.02,wh+.3),dk)
if layer in('lamp','lampf') and stage<4:
    l=bpy.data.lights.new('p','POINT');l.energy=26;l.color=(1,.80,.55);l.shadow_soft_size=.05
    for sx in((-1,) if layer=='lamp' else (1,)):
        o=bpy.data.objects.new('p',l);col.objects.link(o);o.location=(sx*3.62,-.62,1.68)
    sh.node_tree.nodes['Principled BSDF'].inputs['Alpha'].default_value=1
cam((0,-8.75,1.42),(0,0,1.6),33.6)
if len(sys.argv)>7:
    S.render.use_border=True;S.render.use_crop_to_border=True;S.render.border_min_x=0;S.render.border_max_x=.5;S.render.border_min_y=0;S.render.border_max_y=1
if out.endswith('.exr'):
    s=S.render.image_settings;s.file_format='OPEN_EXR';s.color_mode='RGBA';s.color_depth='16'
else:S.render.image_settings.file_format='PNG';S.view_settings.exposure=1
if os.path.exists(out):sys.exit()
S.render.filepath=out;bpy.ops.render.render(write_still=True)
