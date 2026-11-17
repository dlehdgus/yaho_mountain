"""tools/blender/prep_for_mixamo.py — AI로 만든 슈갤 모델을 믹사모(자동 리깅)에 올릴 수 있게 정리한다

실행 (프로젝트 폴더에서, 창 없이):
    "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" -b -P tools/blender/prep_for_mixamo.py
    다른 원본을 쓰려면 맨 뒤에:  -- <원본.glb>

하는 일
    1. tools/blender/raw/sue-ai-src.glb 불러오기
    2. 메시가 아닌 것(조명·빈 노드 등) 지우기, 위치·크기를 메시에 굳히기
    3. 법선 다시 계산(부드럽게) — 원본에 법선이 없어 각진 면이 보이고 게임 외곽선이 갈라짐
    4. 키 1.6m · 발바닥 바닥(0) · 가운데 정렬. 앞은 glTF +Z(= Blender -Y) 그대로
    5. 삼각형 약 1만 개로 줄이기(TARGET_TRIS)
    6. 텍스처 2048 → 1024px, 불투명으로
    7. 내보내기
        tools/blender/out/sue-for-mixamo.fbx   믹사모에 올릴 파일(텍스처 포함)
        tools/blender/out/sue-static.glb       뼈대 없는 확인용(게임에서 크기·색 보기)
        tools/blender/out/preview/            정리 전/후 앞·옆·뒤 미리보기 그림
"""
import math
import os
import sys

import bpy

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import common_bl as cb  # noqa: E402

TARGET_TRIS = 10000

args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
SRC = args[0] if args else os.path.join(cb.HERE, 'raw', 'sue-ai-src.glb')
OUT = os.path.join(cb.HERE, 'out')
PREV = os.path.join(OUT, 'preview')


def main():
    if not os.path.exists(SRC):
        cb.say('원본이 없어요: %s\n  받은 .glb를 이 이름으로 복사해 주세요.' % SRC)
        sys.exit(1)
    os.makedirs(PREV, exist_ok=True)
    src_kb = os.path.getsize(SRC) // 1024

    cb.clean_scene()
    bpy.ops.import_scene.gltf(filepath=SRC)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    if not meshes:
        cb.say('메시가 없어요. 3D 모델 파일이 맞는지 확인해 주세요.')
        sys.exit(1)

    # --- 정리 전 미리보기 (원본 그대로) ---
    tris0 = cb.tri_count(meshes)
    lo, hi = cb.world_bbox(meshes)
    cb.say('원본: 메시 %d개 · 삼각형 %d · 높이 %.3f · 파일 %d KB' % (len(meshes), tris0, hi.z - lo.z, src_kb))
    cb.render_views(meshes, os.path.join(PREV, 'before'))
    w = cb.wire_overlay(meshes[0])
    cb.render_views(meshes + [w], os.path.join(PREV, 'before-face'), views=('front',), res=(520, 520), zoom=(0.72, 0.5))
    bpy.data.objects.remove(w)

    # --- 2. 메시 아닌 것 지우기 + 변환 굳히기 ---
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
    for o in list(bpy.data.objects):
        if o.type != 'MESH':
            bpy.data.objects.remove(o)
    bpy.ops.object.select_all(action='DESELECT')
    for o in meshes:
        o.select_set(True)
    bpy.context.view_layer.objects.active = meshes[0]
    if len(meshes) > 1:
        bpy.ops.object.join()
    body = bpy.context.view_layer.objects.active
    body.name = body.data.name = 'SueGal'
    bpy.ops.object.make_single_user(object=True, obdata=True)   # 메시를 같이 쓰는 객체가 있으면 굳히기가 안 돼서
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # --- 3. 붙어 있어야 할 점 합치기 + 법선 다시(부드럽게) ---
    bpy.ops.object.mode_set(mode='EDIT')
    bpy.ops.mesh.select_all(action='SELECT')
    bpy.ops.mesh.remove_doubles(threshold=0.00001)
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode='OBJECT')
    bpy.ops.object.shade_smooth()   # 각도 나누기 없이 전부 부드럽게: 외곽선이 갈라지지 않게

    # --- 5. 삼각형 줄이기 (크기 맞추기 전에: 점 합치기 기준이 원본 단위라서 순서 상관없음) ---
    tris1 = cb.tri_count([body])
    if tris1 > TARGET_TRIS:
        mod = body.modifiers.new('decimate', 'DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = TARGET_TRIS / tris1
        mod.use_collapse_triangulate = True
        bpy.ops.object.modifier_apply(modifier=mod.name)
    tris2 = cb.tri_count([body])

    # --- 4. 키 1.6 · 발바닥 0 · 가운데 ---
    lo, hi = cb.world_bbox([body])
    s = cb.HEIGHT / (hi.z - lo.z)
    body.scale = (s, s, s)
    bpy.ops.object.transform_apply(scale=True)
    lo, hi = cb.world_bbox([body])
    body.location = (-(lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z)
    bpy.ops.object.transform_apply(location=True)
    lo, hi = cb.world_bbox([body])
    cb.say('크기: 키 %.3f · 폭 %.3f · 두께 %.3f · 발바닥 z=%.3f · %s'
           % (hi.z - lo.z, hi.x - lo.x, hi.y - lo.y, lo.z, cb.facing_report([body])))

    # --- 6. 텍스처 1024 + 불투명 ---
    for im in bpy.data.images:
        if im.size[0] > 0:
            cb.say('그림 %s 투명한 곳: %s' % (im.name, '있음' if cb.image_has_alpha(im) else '없음 → 불투명으로'))
    for m in bpy.data.materials:
        cb.make_opaque(m)
    texs = cb.shrink_textures(OUT, prefix='sue-tex')
    for name, b, a, fp in texs:
        cb.say('텍스처 %s: %dx%d → %dx%d (%s)' % (name, b[0], b[1], a[0], a[1], os.path.basename(fp)))

    # --- 정리 후 미리보기 ---
    cb.render_views([body], os.path.join(PREV, 'after'))
    w = cb.wire_overlay(body)
    cb.render_views([body, w], os.path.join(PREV, 'after-face'), views=('front',), res=(520, 520), zoom=(0.72, 0.5))
    bpy.data.objects.remove(w)

    # --- 7. 내보내기 ---
    bpy.ops.object.select_all(action='DESELECT')
    body.select_set(True)
    fbx = os.path.join(OUT, 'sue-for-mixamo.fbx')
    bpy.ops.export_scene.fbx(
        filepath=fbx, use_selection=True, object_types={'MESH'},
        path_mode='COPY', embed_textures=True,   # 텍스처를 FBX 안에 담는다
        apply_unit_scale=True, apply_scale_options='FBX_SCALE_ALL',
        axis_forward='-Z', axis_up='Y', add_leaf_bones=False, bake_anim=False)
    glb = os.path.join(OUT, 'sue-static.glb')
    export_glb(glb)
    cb.say('정리 결과: 삼각형 %d → %d · 원본 %d KB → FBX %d KB · 확인용 GLB %d KB'
           % (tris0, tris2, src_kb, os.path.getsize(fbx) // 1024, os.path.getsize(glb) // 1024))
    sheet = cb.compare_sheet(PREV, '정리 전 (삼각형 %s)' % format(tris0, ','), '정리 후 (삼각형 %s)' % format(tris2, ','))
    if sheet:
        cb.say('비교 그림: ' + sheet)
    cb.say('만듦: %s\n       %s\n       %s' % (fbx, glb, PREV))


def export_glb(path):
    kw = dict(filepath=path, export_format='GLB', use_selection=True, export_yup=True,
              export_lights=False, export_cameras=False, export_image_format='JPEG')
    try:
        bpy.ops.export_scene.gltf(export_jpeg_quality=88, **kw)
    except TypeError:
        bpy.ops.export_scene.gltf(**kw)


if __name__ == '__main__':
    main()
