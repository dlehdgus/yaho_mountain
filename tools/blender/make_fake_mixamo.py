"""tools/blender/make_fake_mixamo.py — build_sue_glb.py 시험용 '가짜 믹사모 파일' 만들기

진짜 믹사모 파일이 오기 전에 합치기 스크립트가 도는지 보려고, 슈갤 확인용 모델(out/sue-static.glb)에
믹사모와 같은 이름의 뼈(mixamorig:Hips …)를 대충 심고 흔드는 동작 5개(dash 일부러 뺌)를 FBX로 낸다.
엉덩이가 앞으로 이동하게 만들어 '제자리 만들기'도 시험한다. 게임에 쓰는 파일이 아니다.

실행:
    blender -b -P tools/blender/make_fake_mixamo.py -- <내보낼 폴더>   (기본 tools/blender/raw/fake-mixamo/)
그다음:
    blender -b -P tools/blender/build_sue_glb.py -- <그 폴더> <시험.glb>
"""
import math
import os
import sys

import bpy
import mathutils

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_bl as cb  # noqa: E402

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
OUT = os.path.abspath(args[0]) if args else os.path.join(cb.HERE, 'raw', 'fake-mixamo')
SRC = os.path.join(cb.HERE, 'out', 'sue-static.glb')

P = 'mixamorig:'
BONES = [  # 이름, 머리, 꼬리, 부모   (키 1.6, 앞 -Y, 캐릭터 왼쪽 = +X)
    ('Hips', (0, 0, .57), (0, 0, .70), None),
    ('Spine', (0, 0, .70), (0, 0, .92), 'Hips'),
    ('Neck', (0, 0, .92), (0, 0, 1.0), 'Spine'),
    ('Head', (0, 0, 1.0), (0, 0, 1.6), 'Neck'),
    ('LeftArm', (.15, -.083, .87), (.35, -.083, .87), 'Spine'),
    ('LeftForeArm', (.35, -.083, .87), (.62, -.083, .87), 'LeftArm'),
    ('RightArm', (-.15, -.083, .87), (-.35, -.083, .87), 'Spine'),
    ('RightForeArm', (-.35, -.083, .87), (-.62, -.083, .87), 'RightArm'),
    ('LeftUpLeg', (.08, 0, .57), (.08, 0, .30), 'Hips'),
    ('LeftLeg', (.08, 0, .30), (.08, 0, .0), 'LeftUpLeg'),
    ('RightUpLeg', (-.08, 0, .57), (-.08, 0, .30), 'Hips'),
    ('RightLeg', (-.08, 0, .30), (-.08, 0, .0), 'RightUpLeg'),
]


def seg_dist(p, a, b):
    ab = b - a
    t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
    return (a + ab * t - p).length


def main():
    if not os.path.exists(SRC):
        cb.say('먼저 prep_for_mixamo.py를 돌려 %s 를 만들어 주세요' % SRC)
        sys.exit(1)
    os.makedirs(OUT, exist_ok=True)
    cb.clean_scene()
    bpy.ops.import_scene.gltf(filepath=SRC)
    body = next(o for o in bpy.data.objects if o.type == 'MESH')
    mw = body.matrix_world.copy()
    body.parent = None
    body.matrix_world = mw
    for o in list(bpy.data.objects):
        if o is not body:
            bpy.data.objects.remove(o)
    bpy.context.view_layer.objects.active = body
    body.select_set(True)
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # 뼈대
    ad = bpy.data.armatures.new('Armature')
    arm = bpy.data.objects.new('Armature', ad)
    bpy.context.scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode='EDIT')
    for name, h, t, par in BONES:
        eb = ad.edit_bones.new(P + name)
        eb.head, eb.tail = h, t
        if par:
            eb.parent = ad.edit_bones[P + par]
            eb.use_connect = False
    bpy.ops.object.mode_set(mode='OBJECT')

    # 무게: 가장 가까운 뼈 하나에 1.0
    segs = [(P + n, mathutils.Vector(h), mathutils.Vector(t)) for n, h, t, _ in BONES]
    groups = {n: body.vertex_groups.new(name=n) for n, _, _ in segs}
    for v in body.data.vertices:
        best = min(segs, key=lambda s: seg_dist(v.co, s[1], s[2]))
        groups[best[0]].add([v.index], 1.0, 'REPLACE')
    body.parent = arm
    mod = body.modifiers.new('Armature', 'ARMATURE')
    mod.object = arm

    # 동작 (30프레임)
    def make(name, fn, frames=30):
        act = bpy.data.actions.new(name)
        arm.animation_data_create()
        arm.animation_data.action = act
        for pb in arm.pose.bones:
            pb.rotation_mode = 'XYZ'
        for f in range(1, frames + 1):
            ph = (f - 1) / frames * 2 * math.pi
            for pb in arm.pose.bones:
                pb.rotation_euler = (0, 0, 0)
                pb.location = (0, 0, 0)
            fn(arm.pose.bones, ph, f)
            for pb in arm.pose.bones:
                pb.keyframe_insert('rotation_euler', frame=f)
                pb.keyframe_insert('location', frame=f)
        return act

    def B(pbs, n):
        return pbs[P + n]

    def idle(pbs, ph, f):
        B(pbs, 'Spine').rotation_euler.x = .05 * math.sin(ph)
        B(pbs, 'Hips').location = (.03 * math.sin(ph), .01 * math.sin(ph * 2), .02)   # 일부러 옆으로 흔들림

    def gait(amp, fwd):
        def fn(pbs, ph, f):
            B(pbs, 'LeftUpLeg').rotation_euler.x = amp * math.sin(ph)
            B(pbs, 'RightUpLeg').rotation_euler.x = -amp * math.sin(ph)
            B(pbs, 'LeftArm').rotation_euler.y = .3
            B(pbs, 'RightArm').rotation_euler.y = -.3
            # 엉덩이 뼈의 로컬 Z = 세상 앞뒤. 일부러 앞으로 이동(제자리 만들기 시험), Y = 위아래 들썩임
            B(pbs, 'Hips').location = (0, .03 * abs(math.sin(ph)), fwd * f / 30)
        return fn

    def arms_up(rot):
        def fn(pbs, ph, f):
            B(pbs, 'LeftArm').rotation_euler.y = rot * (.5 + .5 * math.sin(ph))
            B(pbs, 'RightArm').rotation_euler.y = -rot * (.5 + .5 * math.sin(ph))
        return fn

    acts = {
        'idle': make('idle', idle),
        'walk': make('walk', gait(.5, .8)),
        'run': make('run', gait(.9, 1.6)),
        'shout': make('shout', arms_up(.6)),
        'cheer': make('cheer', arms_up(1.2)),
    }
    bpy.context.scene.frame_start, bpy.context.scene.frame_end = 1, 30   # 믹사모처럼 동작 길이만큼만
    for k, act in acts.items():
        arm.animation_data.action = act
        bpy.ops.object.select_all(action='DESELECT')
        arm.select_set(True)
        types = {'ARMATURE'}
        if k == 'idle':          # 믹사모 'With Skin'처럼 몸 포함
            body.select_set(True)
            types = {'ARMATURE', 'MESH'}
        fp = os.path.join(OUT, k + '.fbx')
        bpy.ops.export_scene.fbx(filepath=fp, use_selection=True, object_types=types,
                                 bake_anim=True, bake_anim_use_all_actions=False, bake_anim_use_nla_strips=False,
                                 add_leaf_bones=False, path_mode='COPY', embed_textures=(k == 'idle'))
        cb.say('가짜 믹사모: %s (%d KB)' % (fp, os.path.getsize(fp) // 1024))


if __name__ == '__main__':
    main()
