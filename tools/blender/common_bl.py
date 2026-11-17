"""tools/blender/common_bl.py — 두 Blender 스크립트가 같이 쓰는 작은 도구 (Blender 안에서만 돈다)

prep_for_mixamo.py · build_sue_glb.py 가 import 한다. 혼자 실행하는 파일이 아니다.
"""
import math
import os

import bpy
import mathutils

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))   # 프로젝트 폴더
HEIGHT = 1.6        # 키(m), docs/3d-game-plan.md 2-1
TEX_SIZE = 1024     # 텍스처 한 변(px)


def say(msg):
    print('[야호] ' + msg, flush=True)


def clean_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def world_bbox(objs):
    """여러 메시의 세상 좌표 상자 (min, max). 뼈대로 휜 모양까지 보려면 evaluated로 잰다."""
    dg = bpy.context.evaluated_depsgraph_get()
    lo = mathutils.Vector((1e9, 1e9, 1e9))
    hi = -lo
    for o in objs:
        ev = o.evaluated_get(dg)
        me = ev.to_mesh()
        mw = ev.matrix_world
        for v in me.vertices:
            p = mw @ v.co
            for i in range(3):
                lo[i] = min(lo[i], p[i])
                hi[i] = max(hi[i], p[i])
        ev.to_mesh_clear()
    return lo, hi


def tri_count(objs):
    n = 0
    for o in objs:
        for p in o.data.polygons:
            n += len(p.vertices) - 2
    return n


def shrink_textures(path_dir, size=TEX_SIZE, prefix='sue-tex'):
    """모든 그림을 size px 이하로 줄이고 path_dir에 PNG로 저장해 그 파일을 가리키게 한다.
    (FBX에 텍스처를 담으려면 그림이 실제 파일이어야 해서) 돌려주는 값: [(이름, 전 크기, 후 크기, 파일)]"""
    os.makedirs(path_dir, exist_ok=True)
    out = []
    imgs = [im for im in bpy.data.images if im.type == 'IMAGE' and im.size[0] > 0]
    for i, im in enumerate(imgs):
        before = tuple(im.size)
        w, h = before
        if max(w, h) > size:
            k = size / max(w, h)
            im.scale(max(1, round(w * k)), max(1, round(h * k)))
        name = prefix + ('' if len(imgs) == 1 else '-%d' % i) + '.png'
        fp = os.path.join(path_dir, name)
        im.filepath_raw = fp
        im.file_format = 'PNG'
        im.save()
        if im.packed_file:
            im.unpack(method='REMOVE')
        im.filepath = fp
        im.reload()
        out.append((im.name, before, tuple(im.size), fp))
    return out


def image_has_alpha(im):
    """그림에 실제로 투명한 곳(알파 < 0.98)이 있는지."""
    if im.channels < 4:
        return False
    import array
    px = array.array('f', [0.0]) * (len(im.pixels))
    im.pixels.foreach_get(px)
    return min(px[3::4]) < 0.98


def make_opaque(mat):
    """AI 모델이 '반투명(HASHED)'으로 와서 생기는 구멍·정렬 문제를 막는다: 불투명 + 알파 연결 끊기."""
    if hasattr(mat, 'surface_render_method'):
        mat.surface_render_method = 'DITHERED'
    if hasattr(mat, 'blend_method'):
        try:
            mat.blend_method = 'OPAQUE'
        except Exception:
            pass
    if mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                a = n.inputs.get('Alpha')
                if a:
                    for l in list(a.links):
                        mat.node_tree.links.remove(l)
                    a.default_value = 1.0


# ---------- 미리보기 그림 ----------
VIEWS = {   # 이름: 카메라가 있는 쪽 (Blender 좌표: 앞 = -Y, 위 = +Z)
    'front': mathutils.Vector((0, -1, 0)),
    'side': mathutils.Vector((1, 0, 0)),
    'back': mathutils.Vector((0, 1, 0)),
}


def render_views(objs, out_prefix, views=('front', 'side', 'back'), res=(420, 640), zoom=None):
    """objs를 정사영(원근 없음)으로 찍는다. zoom=(가운데 z 비율 0~1, 보이는 높이 비율)이면 그 부분만 크게."""
    scn = bpy.context.scene
    scn.render.engine = 'BLENDER_WORKBENCH'
    sh = scn.display.shading
    sh.light = 'STUDIO'
    sh.color_type = 'TEXTURE'
    sh.show_object_outline = False
    try:
        sh.show_cavity = False
    except Exception:
        pass
    scn.render.resolution_x, scn.render.resolution_y = res
    scn.render.resolution_percentage = 100
    scn.render.film_transparent = False
    scn.render.image_settings.file_format = 'PNG'
    scn.render.image_settings.color_mode = 'RGB'
    if scn.world is None:
        scn.world = bpy.data.worlds.new('W')
    scn.world.color = (1.0, 0.96, 0.98)   # bg #FFF4F9 근처
    try:
        scn.view_settings.view_transform = 'Standard'
        scn.view_settings.exposure = 0.6   # 스튜디오 조명이 어두워서 조금 밝게
    except Exception:
        pass
    lo, hi = world_bbox(objs)
    c = (lo + hi) / 2
    size = hi - lo
    span = max(size.z, max(size.x, size.y) * res[1] / res[0]) * 1.1
    if zoom:
        c.z = lo.z + size.z * zoom[0]
        span = size.z * zoom[1]
    cam_data = bpy.data.cameras.new('PreviewCam')
    cam_data.type = 'ORTHO'
    cam_data.ortho_scale = span
    cam = bpy.data.objects.new('PreviewCam', cam_data)
    scn.collection.objects.link(cam)
    scn.camera = cam
    files = []
    for v in views:
        d = VIEWS[v]
        cam.location = c + d * 10
        cam.rotation_euler = (-d).to_track_quat('-Z', 'Y').to_euler()
        fp = out_prefix + '-' + v + '.png'
        scn.render.filepath = fp
        bpy.ops.render.render(write_still=True)
        files.append(fp)
    bpy.data.objects.remove(cam)
    bpy.data.cameras.remove(cam_data)
    return files


def facing_report(objs):
    """앞 방향 어림 확인: 신발 코는 앞(-Y)으로 튀어나와 있다.
    발 높이(아래 6%) 점들의 y 가운데가 몸 전체 가운데보다 앞(-Y)이면 '앞 맞음'."""
    lo, hi = world_bbox(objs)
    zc = lo.z + (hi.z - lo.z) * 0.06
    ys = []
    for o in objs:
        mw = o.matrix_world
        for v in o.data.vertices:
            p = mw @ v.co
            if p.z < zc:
                ys.append(p.y)
    if not ys:
        return '앞 방향: 모름(그림으로 확인)'
    foot = (min(ys) + max(ys)) / 2
    body = (lo.y + hi.y) / 2
    if foot < body:
        return '앞 방향 맞음(-Y = glTF +Z, 신발 코가 앞쪽)'
    return '앞 방향 확인 필요(신발 코가 뒤쪽? 미리보기 그림을 보기)'


def compare_sheet(prev_dir, label_before, label_after, prefix=('before', 'after'), out_name='compare.png'):
    """before-*/after-* 그림을 ffmpeg로 위아래 두 줄(앞·옆·뒤)로 붙이고 이름표를 단다. ffmpeg 없으면 건너뜀."""
    import shutil
    import subprocess
    ff = shutil.which('ffmpeg')
    if not ff:
        say('ffmpeg가 없어 비교 그림은 건너뛰어요(낱장 그림은 있음)')
        return None
    ins = []
    for p in prefix:
        for v in ('front', 'side', 'back'):
            ins += ['-i', os.path.join(prev_dir, '%s-%s.png' % (p, v))]
    font = 'C\\:/Windows/Fonts/malgun.ttf'
    def lab(txt):
        return "drawtext=fontfile='%s':text='%s':fontsize=30:fontcolor=0x1A1A1A:x=20:y=16" % (font, txt)
    filt = ('[0][1][2]hstack=3,%s[a];[3][4][5]hstack=3,%s[b];[a][b]vstack=2,pad=iw:ih+4:0:0:white' % (lab(label_before), lab(label_after)))
    fs = os.path.join(prev_dir, '_filter.txt')
    with open(fs, 'w', encoding='utf-8') as f:
        f.write(filt)
    out = os.path.join(prev_dir, out_name)
    r = subprocess.run([ff, '-v', 'error', '-y'] + ins + ['-filter_complex_script', fs, '-frames:v', '1', out],
                       stdin=subprocess.DEVNULL, capture_output=True, text=True)
    os.remove(fs)
    if r.returncode != 0:
        say('비교 그림 만들기 건너뜀: ' + r.stderr.strip()[:200])
        return None
    return out


def wire_overlay(obj):
    """줄인 정도를 보이게 검정 철사(와이어) 복제본을 덮는다. 돌려준 객체는 찍은 뒤 지운다."""
    w = obj.copy()
    w.data = obj.data.copy()
    bpy.context.scene.collection.objects.link(w)
    mod = w.modifiers.new('wire', 'WIREFRAME')
    mod.thickness = 0.0015
    mod.use_replace = True
    mat = bpy.data.materials.new('wire_black')
    mat.diffuse_color = (0, 0, 0, 1)
    w.data.materials.clear()
    w.data.materials.append(mat)
    return w
