"""Small helpers for scene.py: materials, boxes, lights and the camera."""
import bpy,math,random,sys
from mathutils import Vector
random.seed(7)
def reset(W,H,samples,scale):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s=bpy.context.scene;s.render.engine='CYCLES';s.cycles.device='CPU';s.cycles.samples=samples;s.cycles.use_denoising=True;s.cycles.use_adaptive_sampling=True;s.cycles.adaptive_threshold=.05
    s.cycles.max_bounces=5;s.cycles.sample_clamp_indirect=6;s.cycles.caustics_reflective=False;s.cycles.caustics_refractive=False
    s.render.resolution_x=W;s.render.resolution_y=H;s.render.resolution_percentage=scale;s.view_settings.view_transform='AgX'
    s.render.threads_mode='FIXED';s.render.threads=2 if len(sys.argv)<5 else int(sys.argv[4])
    s.world=bpy.data.worlds.new('w');s.world.use_nodes=True
    return s
def mat(name,color=(1,1,1),rough=.5,metal=0,**k):
    m=bpy.data.materials.new(name);m.use_nodes=True;b=m.node_tree.nodes['Principled BSDF']
    b.inputs['Base Color'].default_value=(*color,1);b.inputs['Roughness'].default_value=rough;b.inputs['Metallic'].default_value=metal
    for n,v in k.items():b.inputs[n.replace('_',' ')].default_value=v
    return m
def imgmat(name,path,emit=0,rough=.4):
    m=mat(name,rough=rough);n=m.node_tree;t=n.nodes.new('ShaderNodeTexImage');t.image=bpy.data.images.load(path);b=n.nodes['Principled BSDF']
    n.links.new(t.outputs['Color'],b.inputs['Base Color'])
    if emit:n.links.new(t.outputs['Color'],b.inputs['Emission Color']);b.inputs['Emission Strength'].default_value=emit
    return m
def obj(name,verts,faces,m=None,uv=None):
    me=bpy.data.meshes.new(name);me.from_pydata(verts,[],faces)
    if uv:
        l=me.uv_layers.new();
        for i,c in enumerate(uv):l.data[i].uv=c
    o=bpy.data.objects.new(name,me);bpy.context.scene.collection.objects.link(o)
    for x in(m if isinstance(m,list) else [m] if m else []):me.materials.append(x)
    return o
def box(name,c,s,m,bev=0,seg=3):
    x,y,z=[v/2 for v in s];v=[(a*x,b*y,d*z) for a in(-1,1) for b in(-1,1) for d in(-1,1)]
    o=obj(name,v,[(0,1,3,2),(4,6,7,5),(0,4,5,1),(2,3,7,6),(0,2,6,4),(1,5,7,3)],m);o.location=c
    if bev:
        b=o.modifiers.new('b','BEVEL');b.width=bev;b.segments=seg
        for p in o.data.polygons:p.use_smooth=True
    return o
def area(loc,to,size,power,color=(1,1,1),sy=None):
    l=bpy.data.lights.new('a','AREA');l.energy=power;l.color=color;l.size=size
    if sy:l.shape='RECTANGLE';l.size_y=sy
    o=bpy.data.objects.new('a',l);bpy.context.scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();return o
def cam(loc,to,lens,f=None,focus=None,shift=0):
    c=bpy.data.cameras.new('c');c.lens=lens;c.shift_y=shift;o=bpy.data.objects.new('c',c);bpy.context.scene.collection.objects.link(o);o.location=loc;o.rotation_euler=(Vector(to)-Vector(loc)).to_track_quat('-Z','Y').to_euler();bpy.context.scene.camera=o
    if f:c.dof.use_dof=True;c.dof.aperture_fstop=f;c.dof.focus_distance=focus
