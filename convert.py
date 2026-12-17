import bpy
from pathlib import Path
root = Path(__file__).resolve().parent
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.fbx(filepath=str(root/'Shinano/FBX/Shinano.fbx'), use_anim=False)
for obj in list(bpy.context.scene.objects):
    if obj.type != 'MESH':
        continue
    if obj.name in ['Cloth_under_bra','Cloth_under_shorts']:
        bpy.data.objects.remove(obj, do_unlink=True)
        continue
    if obj.data.shape_keys:
        if obj.name=='Body':
            keys=obj.data.shape_keys.key_blocks
            assert 'vrc.v_aa' in keys
            for key in reversed(list(keys)[1:]):
                if key.name!='vrc.v_aa':
                    obj.shape_key_remove(key)
            continue
        for key in obj.data.shape_keys.key_blocks:
            if key.name in ['Corset','Toe_heels','Shrink_Foot'] or (
                obj.name=='Body_base' and key.name.startswith(('Shrink_Upper_arm','Shrink_Elbow','Shrink_Low_arm','Shrink_Chest','Shrink_Breast','Shrink_Spine','Shrink_Hip_all','Shrink_Upper_leg','Shrink_Knees','Shrink_Lower_leg','Shrink_Ankle'))):
                key.value=1
        bpy.context.view_layer.objects.active=obj
        bpy.ops.object.shape_key_remove(all=True,apply_mix=True)
for mat in bpy.data.materials:
    mat.use_nodes=False
bpy.ops.export_scene.gltf(filepath=str(root/'avatar.glb'),export_animations=False,export_morph=True,export_materials='EXPORT',export_image_format='NONE')

