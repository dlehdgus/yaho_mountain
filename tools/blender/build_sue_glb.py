"""tools/blender/build_sue_glb.py — 믹사모에서 받은 FBX들을 게임용 슈갤 모델 하나(sue.glb)로 합친다

실행 (프로젝트 폴더에서, 창 없이):
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P tools/blender/build_sue_glb.py
    시험할 때만:  ... -- <FBX 폴더> <내보낼 .glb>   (기본은 tools/blender/mixamo/ → assets/models/sue.glb)

넣을 파일 (tools/blender/mixamo/, 안내서 docs/mixamo-guide.md)
    idle.fbx   With Skin (몸 포함) — 이 파일 하나만 몸이 있으면 된다
    walk.fbx · run.fbx · dash.fbx · shout.fbx · cheer.fbx   Without Skin (동작만)
    idle·walk·run은 꼭, dash·shout·cheer는 없으면 게임이 대신한다(run 빠르게, idle)

하는 일
    1. 몸이 있는 FBX를 불러오고, 나머지 FBX에서 동작만 가져와 붙인다
    2. 동작 이름 = 파일 이름(idle·walk·run·dash·shout·cheer)
    3. walk·run·dash만 엉덩이 뼈의 앞뒤 이동을 0으로(제자리). 좌우 흔들림·위아래 들썩임은 남긴다
    4. 키 1.6 · 발바닥 0 · 앞 +Z(glTF) 확인(돌리지는 않고 알려만 줌)
    4-1. 머리카락 조각을 머리 뼈에만 붙인다(믹사모가 포니테일을 팔에 붙이는 문제)
    5. 텍스처 1024px (믹사모 파일에 그림이 빠졌으면 tools/blender/out/sue-tex.png를 붙인다)
    6. assets/models/sue.glb로 내보내고 python -I tools/glb_to_js.py까지
"""
import os
import shutil
import subprocess
import sys

import bpy
import mathutils

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_bl as cb  # noqa: E402

CLIPS = ['idle', 'walk', 'run', 'dash', 'shout', 'cheer']
NEED = ['idle', 'walk', 'run']
MAX_MB = 3.0

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SRC_DIR = os.path.abspath(args[0]) if len(args) > 0 else os.path.join(cb.HERE, 'mixamo')
OUT_GLB = os.path.abspath(args[1]) if len(args) > 1 else os.path.join(cb.ROOT, 'assets', 'models', 'sue.glb')
DEFAULT_OUT = os.path.abspath(os.path.join(cb.ROOT, 'assets', 'models', 'sue.glb'))
FALLBACK_TEX = os.path.join(cb.HERE, 'out', 'sue-tex.png')


def stop(msg):
    cb.say(msg)
    sys.exit(1)


def find_files():
    if not os.path.isdir(SRC_DIR):
        stop('믹사모 폴더가 아직 없어요: %s\n'
             '  docs/mixamo-guide.md 대로 믹사모에서 받은 FBX를 이 폴더에 넣고 다시 돌려 주세요.' % SRC_DIR)
    found, extra = {}, []
    for f in sorted(os.listdir(SRC_DIR)):
        stem, ext = os.path.splitext(f)
        if ext.lower() != '.fbx':
            continue
        k = stem.strip().lower()
        if k in CLIPS:
            found[k] = os.path.join(SRC_DIR, f)
        else:
            extra.append(f)
    if extra:
        cb.say('이름이 약속과 달라 건너뛰는 파일: %s\n  (쓰려면 idle·walk·run·dash·shout·cheer 중 하나로 이름을 바꿔 주세요)' % ', '.join(extra))
    if not found:
        stop('%s 안에 FBX가 없어요.\n'
             '  idle.fbx(With Skin) · walk.fbx · run.fbx 를 먼저 넣어 주세요. 안내서: docs/mixamo-guide.md' % SRC_DIR)
    miss = [k for k in NEED if k not in found]
    if miss:
        stop('꼭 필요한 동작이 빠졌어요: %s.fbx\n  믹사모에서 받아 %s 에 넣고 다시 돌려 주세요.' % ('.fbx, '.join(miss), SRC_DIR))
    opt = [k for k in CLIPS if k not in found and k not in NEED]
    if opt:
        cb.say('없어도 되는 동작이 빠졌어요(게임이 대신함): ' + ', '.join(opt))
    return found


def import_fbx(path):
    before = set(bpy.data.objects)
    acts_before = set(bpy.data.actions)
    # 끝 뼈(HeadTop_End 등)도 그대로 둔다: ignore_leaf_bones를 켜면 진짜 끝 뼈(손·발)까지 빠질 수 있다
    bpy.ops.import_scene.fbx(filepath=path, ignore_leaf_bones=False, automatic_bone_orientation=False)
    objs = [o for o in bpy.data.objects if o not in before]
    acts = [a for a in bpy.data.actions if a not in acts_before]
    return objs, acts


def first(objs, kind):
    for o in objs:
        if o.type == kind:
            return o
    return None


def hips_bone(arm):
    for b in arm.data.bones:
        if b.parent is None:
            return b
    return None


LOCO = ('walk', 'run', 'dash')   # 앞으로 나아가는 동작만 제자리로 만든다


def strip_root_motion(action, arm, hips):
    """엉덩이(뿌리) 뼈의 '앞뒤' 이동만 0으로(좌우 흔들림·위아래 들썩임은 남김).
    어느 축이 앞뒤인지는 뼈 축을 세상 좌표로 바꿔 세상 Y(앞뒤)와 가장 나란한 축을 고른다."""
    m = (arm.matrix_world @ hips.matrix_local).to_3x3()
    fw = [abs((m @ mathutils.Vector(v)).normalized().y) for v in ((1, 0, 0), (0, 1, 0), (0, 0, 1))]
    axis = fw.index(max(fw))
    path = 'pose.bones["%s"].location' % hips.name
    n = 0
    for fc in iter_fcurves(action):
        if fc.data_path == path and fc.array_index == axis:
            for kp in fc.keyframe_points:
                kp.co.y = 0.0
                kp.handle_left.y = 0.0
                kp.handle_right.y = 0.0
            fc.update()
            n += 1
    return n


TUBE = 0.11   # 팔(소매) 굵기 한계: 팔 뼈 중심선에서 이보다 멀면 머리카락(m, 키 1.6 기준). 소매는 10cm 안, 머리끝은 14cm 밖


def arm_chain(arm, bone_name):
    """bone_name이 어깨·위팔·아래팔·손 뼈면 그쪽 팔의 중심선 점들(세상 좌표)을, 아니면 None"""
    short = bone_name.split(':')[-1]
    for side in ('Left', 'Right'):
        if short.startswith(side) and any(short[len(side):].startswith(p) for p in ('Shoulder', 'Arm', 'ForeArm', 'Hand')):
            pts = []
            for p in ('Arm', 'ForeArm', 'Hand'):
                b = next((b for b in arm.data.bones if b.name.split(':')[-1] == side + p), None)
                if b:
                    pts.append(arm.matrix_world @ b.head_local)
                    last = b
            if len(pts) < 2:
                return None
            pts.append(arm.matrix_world @ last.tail_local)
            return pts
    return None


def dist_polyline(p, pts):
    best = 1e9
    for a, b in zip(pts, pts[1:]):
        ab = b - a
        t = max(0.0, min(1.0, (p - a).dot(ab) / max(1e-9, ab.length_squared)))
        best = min(best, (a + ab * t - p).length)
    return best


def cut_hair_from_arm(o, arm, head_name):
    """머리카락(머리 뼈 절반 이상)과 팔(팔 뼈 절반 이상)이 맞닿은 곳을 떼어 낸다.
    삼각형마다 머리 쪽/팔 쪽을 정하고(꼭짓점 다수결), 두 쪽 삼각형 사이 모서리를 자른 뒤,
    각 점은 자기가 속한 삼각형 쪽 뼈만 따르게 한다. 한 삼각형이 머리와 팔에 걸치면 팔을 내릴 때 가시처럼 늘어나서."""
    import bmesh
    gi = {g.name: g.index for g in o.vertex_groups}
    if head_name not in gi:
        return 0
    hid = gi[head_name]
    arm_ids = {g.index for g in o.vertex_groups if arm_chain(arm, g.name)}
    bm = bmesh.new()
    bm.from_mesh(o.data)
    dl = bm.verts.layers.deform.active
    if dl is None:
        bm.free()
        return 0

    def vclass(v):
        d = v[dl]
        h = d.get(hid, 0.0)
        a = sum(w for g, w in d.items() if g in arm_ids)
        if h + a < 0.4:
            return None   # 몸통·목 쪽 점(머리·팔 몫이 적음)
        return 'H' if h >= a else 'A'

    vc = {v: vclass(v) for v in bm.verts}
    fc = {}
    for f in bm.faces:
        cs = [vc[v] for v in f.verts]
        nh, na = cs.count('H'), cs.count('A')
        fc[f] = 'H' if nh and nh >= na else ('A' if na else None)
    cut = []
    for e in bm.edges:
        ks = {fc[f] for f in e.link_faces}
        if 'H' in ks and 'A' in ks:
            cut.append(e)
    if cut:
        bmesh.ops.split_edges(bm, edges=cut)
    for v in bm.verts:
        ks = {fc.get(f) for f in v.link_faces} - {None}
        d = v[dl]
        if ks == {'H'}:
            aw = sum(w for g, w in d.items() if g in arm_ids)
            if aw > 0:
                for g in [g for g in d.keys() if g in arm_ids]:
                    del d[g]
                d[hid] = d.get(hid, 0.0) + aw
        elif ks == {'A'}:
            hw = d.get(hid, 0.0)
            if hw > 0:
                tops = [g for g in d.keys() if g in arm_ids]
                if tops:
                    t = max(tops, key=lambda g: d[g])
                    del d[hid]
                    d[t] = d[t] + hw
    bm.to_mesh(o.data)
    o.data.update()
    bm.free()
    return len(cut)


def reattach_hair(arm, meshes, share=0.6):
    """머리카락이 팔에 끌려가는 것 고치기.
    슈갤은 큰 포니테일이 팔 바로 위에 있어서 믹사모 자동 리깅이 머리카락을 팔 뼈에 붙인다.
    1) 점의 share(60%) 이상이 머리 뼈 시작점(턱)보다 위에 있는 조각(따로 떨어진 덩어리)은 통째로,
    1-2) 턱보다 위의 점은 하나씩, 2) 어깨 높이로 늘어진 머리끝은 팔과의 거리로 골라 머리 뼈 하나에만 100% 붙인다.
    돌려주는 값: (모든 점 수, 조각 수, 턱 위 낱점 수, 머리끝 점 수) 또는 None"""
    import bmesh
    head = next((b for b in arm.data.bones if b.name.split(':')[-1].lower() == 'head'), None)
    if head is None:
        cb.say('머리 뼈(Head)를 못 찾아서 머리카락 고치기는 건너뛰어요')
        return None
    chin_z = (arm.matrix_world @ head.head_local).z
    k = cb.HEIGHT / 1.6   # 키 1.6 기준 거리(m)를 키에 맞춰
    n_isl = n_up = n_v = n_tip = n_cut = 0
    for o in meshes:
        vg_head = o.vertex_groups.get(head.name) or o.vertex_groups.new(name=head.name)
        mw = o.matrix_world
        bm = bmesh.new()
        bm.from_mesh(o.data)
        bm.verts.ensure_lookup_table()
        seen = set()
        pick = []
        for v in bm.verts:
            if v.index in seen:
                continue
            stack, grp = [v], []
            seen.add(v.index)
            while stack:
                x = stack.pop()
                grp.append(x.index)
                for e in x.link_edges:
                    y = e.other_vert(x)
                    if y.index not in seen:
                        seen.add(y.index)
                        stack.append(y)
            up = sum(1 for i in grp if (mw @ o.data.vertices[i].co).z >= chin_z)
            if up >= share * len(grp):
                pick.extend(grp)
                n_isl += 1
        bm.free()
        # 규칙 1-2: 조각 하나짜리(믹사모가 점을 이어 붙여 한 덩어리로 돌려준다)를 위해 턱보다 위의 점은 하나씩 머리 뼈로
        picked = set(pick)
        for i, v in enumerate(o.data.vertices):
            if i not in picked and (mw @ v.co).z >= chin_z:
                pick.append(i)
                picked.add(i)
                n_up += 1
        # 규칙 1 적용: 고른 점은 머리 뼈 100%
        if pick:
            for vg in o.vertex_groups:
                if vg is not vg_head:
                    vg.remove(pick)
            vg_head.add(pick, 1.0, 'REPLACE')
        # 규칙 2: 턱 아래로 늘어진 머리카락 끝(어깨 높이). T자 포즈에서 포니테일 아랫면이 팔 윗면에 얹혀 있어서
        # 믹사모가 둘을 한 면으로 이어 붙인다. 팔 중심선에서 TUBE보다 먼 점은 머리카락(팔 몫을 전부 머리 뼈로)으로 보고,
        # 머리카락 점과 팔 점을 잇는 모서리는 잘라 둘을 떼어 낸다(안 자르면 팔을 내릴 때 면이 길게 늘어난다).
        # 팔보다 아래·몸통 쪽(겨드랑이·배낭)은 건드리지 않는다.
        idx = {g.index: g for g in o.vertex_groups}
        W = [{idx[g.group].name: g.weight for g in v.groups if g.weight > 0} for v in o.data.vertices]
        chains = {sd: arm_chain(arm, sd + 'Arm') for sd in ('Left', 'Right')}
        changed = set()
        fixed_arm = set()
        for i, v in enumerate(o.data.vertices):
            if i in picked:
                continue
            p = mw @ v.co
            ch = chains['Left' if p.x > 0 else 'Right']
            if not ch:
                continue
            a0 = ch[0]
            if abs(p.x) < abs(a0.x) + 0.02 * k:
                continue   # 몸통 쪽(겨드랑이·가슴)
            behind = p.y > a0.y + TUBE * k and abs(p.x) > abs(a0.x) + 0.04 * k   # 등 뒤로 늘어진 포니테일 끝
            if p.z < a0.z - 0.03 * k and not behind:
                continue   # 팔 아래
            armw = sum(w for n, w in W[i].items() if arm_chain(arm, n))
            if armw <= 0:
                continue
            hw = W[i].get(head.name, 0.0)
            if dist_polyline(p, ch) > TUBE * k or hw >= armw:
                # 머리카락: 팔 몫을 전부 머리 뼈로
                W[i] = {n: w for n, w in W[i].items() if not arm_chain(arm, n)}
                W[i][head.name] = hw + armw
                changed.add(i)
                n_tip += 1
            elif hw > 0:
                # 소매인데 믹사모가 머리 뼈를 조금 섞어 둔 점: 머리 몫을 가장 큰 팔 뼈로 (경계를 또렷하게)
                top = max((n for n in W[i] if arm_chain(arm, n)), key=lambda n: W[i][n])
                W[i].pop(head.name)
                W[i][top] += hw
                fixed_arm.add(i)
        for i in changed | fixed_arm:
            for vg in o.vertex_groups:
                vg.remove([i])
            for n, w in W[i].items():
                if w > 1e-4:
                    (o.vertex_groups.get(n) or o.vertex_groups.new(name=n)).add([i], w, 'REPLACE')
        n_cut += cut_hair_from_arm(o, arm, head.name)
        n_v += len(pick) + len(changed)
    return n_v, n_isl, n_up, n_tip, n_cut


def dedupe_images():
    """믹사모 FBX는 같은 그림을 두 번 담아 오기도 한다(Image_0, Image_0.001). 같은 파일이면 하나로."""
    first = {}
    for im in list(bpy.data.images):
        key = (bpy.path.abspath(im.filepath).lower(), tuple(im.size))
        if not key[0]:
            continue
        if key in first:
            im.user_remap(first[key])
            bpy.data.images.remove(im)
        else:
            first[key] = im


def missing_bones(action, arm):
    """동작이 움직이는 뼈 중 몸의 뼈대에 없는 이름 (믹사모에 다시 올리면 mixamorig1: 처럼 바뀔 수 있음)"""
    have = set(b.name for b in arm.data.bones)
    want = set()
    for fc in iter_fcurves(action):
        p = fc.data_path
        if p.startswith('pose.bones["'):
            want.add(p.split('"')[1])
    return sorted(want - have), len(want)


def iter_fcurves(action):
    """Blender 4.4+ (슬롯 동작)과 옛 방식 모두에서 fcurve를 돈다."""
    if hasattr(action, 'layers') and len(getattr(action, 'layers', [])):
        for layer in action.layers:
            for strip in layer.strips:
                for bag in getattr(strip, 'channelbags', []):
                    for fc in bag.fcurves:
                        yield fc
        return
    for fc in getattr(action, 'fcurves', []):
        yield fc


def push_clip(arm, action, name):
    """동작을 NLA 트랙(이름 = 클립 이름)으로 붙인다. glTF는 트랙 하나를 애니메이션 하나로 내보낸다."""
    action.name = name
    action.use_fake_user = True
    if arm.animation_data is None:
        arm.animation_data_create()
    tr = arm.animation_data.nla_tracks.new()
    tr.name = name
    start = int(action.frame_range[0])
    st = tr.strips.new(name, start, action)
    if hasattr(st, 'action_slot') and getattr(action, 'slots', None) and len(action.slots):
        try:
            st.action_slot = action.slots[0]
        except Exception:
            pass
    tr.mute = False
    return tr


def usable(im):
    """그림에 실제 픽셀이 있는지 (믹사모 FBX가 그림을 안 담고 파일 이름만 적어 올 때가 있다)"""
    return im is not None and (im.has_data or im.size[0] > 0)


def fix_material(meshes):
    have_img = False
    empty_nodes = []
    for o in meshes:
        for m in o.data.materials:
            if m is None:
                continue
            cb.make_opaque(m)
            for n in (m.node_tree.nodes if m.node_tree else []):
                if n.type == 'TEX_IMAGE':
                    if usable(n.image):
                        have_img = True
                    else:
                        empty_nodes.append(n)
    if have_img and not empty_nodes:
        return 'FBX 안의 그림'
    if not os.path.exists(FALLBACK_TEX):
        cb.say('텍스처가 없어요. 먼저 prep_for_mixamo.py를 돌리면 tools/blender/out/sue-tex.png가 생겨요(색 없이 계속)')
        return '없음'
    img = bpy.data.images.load(FALLBACK_TEX)
    for n in empty_nodes:   # 이름만 있고 픽셀이 없는 그림 칸은 sue-tex.png로 채운다
        n.image = img
    if have_img or empty_nodes:
        return 'tools/blender/out/sue-tex.png (FBX 그림이 비어 있어서 채움)'
    for o in meshes:
        if not o.data.materials:
            o.data.materials.append(bpy.data.materials.new('SueGal'))
        for m in o.data.materials:
            m.use_nodes = True
            nt = m.node_tree
            bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
            if bsdf is None:
                continue
            tex = nt.nodes.new('ShaderNodeTexImage')
            tex.image = img
            nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
            cb.make_opaque(m)
    return 'tools/blender/out/sue-tex.png (FBX에 그림이 없어서 붙임)'


def export_glb(path):
    kw = dict(filepath=path, export_format='GLB', use_selection=False, export_yup=True,
              export_lights=False, export_cameras=False, export_skins=True,
              export_animations=True, export_animation_mode='NLA_TRACKS',
              export_def_bones=True, export_image_format='JPEG', export_jpeg_quality=88,
              export_optimize_animation_size=True)
    while True:
        try:
            bpy.ops.export_scene.gltf(**kw)
            return
        except TypeError as e:   # Blender 판마다 없는 옵션은 빼고 다시
            bad = [k for k in list(kw) if k != 'filepath' and ('"%s"' % k in str(e) or "'%s'" % k in str(e))]
            if not bad:
                raise
            for k in bad:
                cb.say('내보내기 옵션 %s 없음 → 빼고 다시' % k)
                kw.pop(k)


def main():
    files = find_files()
    cb.clean_scene()

    # --- 1. 몸이 있는 파일 고르기 (idle 먼저) ---
    order = sorted(files, key=lambda k: (k != 'idle', CLIPS.index(k)))
    arm = None
    meshes = []
    clips = {}
    for k in order:
        objs, acts = import_fbx(files[k])
        ms = [o for o in objs if o.type == 'MESH']
        a = first(objs, 'ARMATURE')
        if a is None:
            cb.say('%s.fbx 에 뼈대가 없어요(믹사모에서 받은 파일이 맞는지 확인) → 건너뜀' % k)
            for o in objs:
                bpy.data.objects.remove(o)
            continue
        act = a.animation_data.action if a.animation_data and a.animation_data.action else (acts[0] if acts else None)
        if arm is None and ms:
            arm, meshes = a, ms
            if act:
                clips[k] = act
            cb.say('몸: %s.fbx (메시 %d개, 뼈 %d개)' % (k, len(ms), len(a.data.bones)))
        else:
            if act:
                act.use_fake_user = True
                clips[k] = act
            for o in objs:   # 동작만 남기고 뼈대·몸은 버린다
                bpy.data.objects.remove(o)
    if arm is None:
        stop('몸(메시)이 들어 있는 FBX가 없어요.\n'
             '  믹사모에서 idle을 받을 때 Skin을 "With Skin"으로 골라 다시 받아 주세요.')

    # --- 2·3. 동작 붙이기 + 제자리 ---
    if arm.animation_data:
        arm.animation_data.action = None
    hips = hips_bone(arm)
    bad_clips = []
    for k in CLIPS:
        if k in clips:
            miss, total = missing_bones(clips[k], arm)
            if miss and len(miss) * 2 > total:
                bad_clips.append(k)
            n = strip_root_motion(clips[k], arm, hips) if (hips and k in LOCO) else 0
            push_clip(arm, clips[k], k)
            fr = clips[k].frame_range
            cb.say('동작 %-5s %3d프레임%s%s' % (k, fr[1] - fr[0] + 1,
                   ' · 엉덩이 앞뒤 이동 0으로' if n else '',
                   ' · 뼈 이름 안 맞음 %d개(예: %s)' % (len(miss), miss[0]) if miss else ''))
    if bad_clips:
        stop('이 동작들은 뼈 이름이 몸과 달라서 움직이지 않아요: %s\n'
             '  믹사모에 캐릭터를 다시 올렸다면 뼈 이름이 바뀌어요. 지금 올린 캐릭터로 동작 전부(idle 포함)를 다시 받아 주세요.'
             % ', '.join(bad_clips))
    for a in list(bpy.data.actions):   # 안 쓰는 동작(믹사모 T자 포즈 등) 지우기
        if a not in clips.values():
            bpy.data.actions.remove(a)

    # --- 4. 키 1.6 · 발바닥 0 · 앞 +Z ---
    arm.data.pose_position = 'REST'
    bpy.context.view_layer.update()
    lo, hi = cb.world_bbox(meshes)
    s = cb.HEIGHT / max(1e-6, hi.z - lo.z)
    arm.scale = arm.scale * s
    bpy.context.view_layer.update()
    lo, hi = cb.world_bbox(meshes)
    arm.location = arm.location - mathutils.Vector(((lo.x + hi.x) / 2, (lo.y + hi.y) / 2, lo.z))
    bpy.context.view_layer.update()
    face = cb.facing_report(meshes)   # 자동으로 돌리지는 않는다(치마·배낭 때문에 틀릴 수 있음)
    if '확인 필요' in face:
        face += ' → 게임에서 뒤를 보면 game/common.js 맨 위 MODEL.turn = Math.PI'
    lo, hi = cb.world_bbox(meshes)
    cb.say('크기: 키 %.3f · 발바닥 z=%.3f · %s' % (hi.z - lo.z, lo.z, face))
    fixed = reattach_hair(arm, meshes)
    if fixed:
        cb.say('머리카락을 머리 뼈에만 붙임: 점 %d개 (턱 위 조각 %d개 · 턱 위 낱점 %d개 · 어깨에 늘어진 머리끝 %d개) · 팔과 떼어 낸 모서리 %d개' % fixed)
    arm.data.pose_position = 'POSE'

    # --- 5. 텍스처 (버린 몸에 딸린 그림·재질은 먼저 치운다) ---
    bpy.data.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
    dedupe_images()
    src = fix_material(meshes)
    texs = cb.shrink_textures(os.path.join(cb.HERE, 'out'), prefix='sue-glb-tex')
    for name, b, a, fp in texs:
        cb.say('텍스처(%s): %dx%d → %dx%d' % (src, b[0], b[1], a[0], a[1]))

    # --- 6. 내보내기 ---
    for o in list(bpy.data.objects):   # 몸·뼈대 말고는 내보내지 않는다
        if o is not arm and o not in meshes:
            bpy.data.objects.remove(o)
    os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
    export_glb(OUT_GLB)
    mb = os.path.getsize(OUT_GLB) / 1024 / 1024
    tris = cb.tri_count(meshes)
    cb.say('만듦: %s (%.1f MB · 삼각형 %d · 동작 %s)' % (OUT_GLB, mb, tris, ', '.join(k for k in CLIPS if k in clips)))
    if mb > MAX_MB:
        cb.say('파일이 %.0fMB보다 커요. 휴대폰에서 느릴 수 있어요(동작 수를 줄이거나 텍스처를 더 줄이기)' % MAX_MB)
    if tris > 10000:
        cb.say('삼각형이 1만 개보다 많아요: prep_for_mixamo.py로 정리한 FBX를 믹사모에 올렸는지 확인')

    # --- 서버 없이 열 때용 .glb.js ---
    if os.path.abspath(OUT_GLB) == DEFAULT_OUT:
        py = shutil.which('python') or sys.executable
        r = subprocess.run([py, '-I', '-X', 'utf8', os.path.join(cb.ROOT, 'tools', 'glb_to_js.py'), OUT_GLB],
                           cwd=cb.ROOT, stdin=subprocess.DEVNULL, capture_output=True, text=True,
                           encoding='utf-8', errors='replace', env=dict(os.environ, PYTHONIOENCODING='utf-8'))
        cb.say((r.stdout or r.stderr).strip())
    else:
        cb.say('시험 출력이라 .glb.js는 만들지 않아요')


if __name__ == '__main__':
    main()
