#!/usr/bin/env python3
"""
blender_stickman_3d.py — THE SIGNATURE 3D SHOT for the Gilded Ledger film.

Builds and renders a rigged, named, 3D stick-man host ("the Managing
Director") entirely in code — no .blend file, no add-ons, no assets — so the
same script runs in a Blender GUI, `blender -b -P <script>`, or
`pip install bpy==4.5.*` on Kaggle (Python 3.11).

WHAT IT DRAWS (the shot the 2D film cuts away to, 0.8-1.2 s inserts):
  A warm champagne-paper stage. The MD walks in from the left, plants his
  feet (landing squash), turns, points at a rising 3D bar chart, the gold
  hero bar lands under his fingertip, a $ verdict plate materialises on the
  wall, he takes it (blink + recoil) and settles to idle. Camera: slow
  dolly-in with a subtle roll — one operator move per shot.

OUTPUT
  <out-dir>/f%05d.png   RGBA plates (film-transparent background), named to
                        drop straight into the film's shot3d loader
                        (src/lib/engine/shot3d.ts expects f%05d.png).

ENGINES (auto)
  1. EEVEE (GPU, EGL headless — free-GPU Kaggle sessions with T4/P100),
  2. Cycles + CUDA/OptiX (free-GPU),
  3. Cycles CPU (always works — Kaggle CPU sessions, CI, this sandbox).

USAGE
  python blender_stickman_3d.py --seconds 6 --fps 30 --res 960x540 --out-dir plates/hook
  blender -b --factory-startup -P blender_stickman_3d.py -- --seconds 6 --out-dir plates/hook
"""
import argparse
import math
import os
import sys

import bpy
from mathutils import Vector

# ── Gilded Ledger palette (matches src/lib/engine/theme.ts) ──────────────────
INK = (0.055, 0.075, 0.062, 1.0)        # #0E1310 deep green-charcoal
TEE = (0.055, 0.184, 0.141, 1.0)        # #0E2F24 emerald tee
GOLD = (0.851, 0.725, 0.306, 1.0)       # #D9B942-ish vest gold
GOLD_DEEP = (0.561, 0.431, 0.071, 1.0)  # #8F6E12
PAPER = (0.886, 0.851, 0.769, 1.0)      # #E2D9C4 champagne
SHADOW = (0.431, 0.388, 0.314, 1.0)
OXBLOOD = (0.557, 0.184, 0.235, 1.0)    # #8E2F3C
IVORY = (0.976, 0.949, 0.871, 1.0)      # #F9F2DF head ivory

FPS = 30


def arg_after(name, default=None):
    """Reads --name from argv (works both under `python script.py` and
    `blender -b -P script.py -- --name value`)."""
    a = sys.argv
    if name in a:
        return a[a.index(name) + 1]
    return default


def flat_mat(name, rgb, rough=0.6, spec=0.2, emit=0.0):
    """One flat Principled material — the 2D film's flat ink translated to 3D."""
    m = bpy.data.materials.get(name)
    if m is None:
        m = bpy.data.materials.new(name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get("Principled BSDF")
    bsdf.inputs["Base Color"].default_value = rgb
    bsdf.inputs["Roughness"].default_value = rough
    try:
        bsdf.inputs["Specular IOR Level"].default_value = spec
    except KeyError:
        pass
    if emit > 0:
        bsdf.inputs["Emission Color"].default_value = rgb
        bsdf.inputs["Emission Strength"].default_value = emit
    return m


def add_capsule(name, radius, depth, mat, loc=(0, 0, 0), rot=(0, 0, 0)):
    """A capsule limb segment: cylinder + two hemispheres, joined."""
    bpy.ops.mesh.primitive_cylinder_add(radius=radius, depth=depth, location=loc, rotation=rot)
    cyl = bpy.context.active_object
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=16, ring_count=8)
    top = bpy.context.active_object
    bot = bpy.context.active_object  # placeholder; both spheres at same loc then moved
    bot.location.z = loc[2] - depth / 2
    bpy.ops.mesh.primitive_uv_sphere_add(radius=radius, location=loc, segments=16, ring_count=8)
    bot2 = bpy.context.active_object
    bot2.location.z = loc[2] - depth / 2
    top.location.z = loc[2] + depth / 2
    for o in (cyl, top, bot2):
        o.data.materials.append(mat)
    bpy.ops.object.select_all(action="DESELECT")
    for o in (cyl, top, bot2):
        o.select_set(True)
    bpy.context.view_layer.objects.active = cyl
    bpy.ops.object.join()
    obj = bpy.context.active_object
    obj.name = name
    return obj


def build_armature():
    """The MD's skeleton — a real armature, so gestures are keyed on bones."""
    bpy.ops.object.armature_add(radius=0.1, location=(0, 0, 0))
    arm = bpy.context.active_object
    arm.name = "MD_Rig"
    arm.data.name = "MD_RigData"
    bpy.ops.object.mode_set(mode="EDIT")
    # start clean (armature_add creates one bone)
    e = arm.data.edit_bones
    root = e[0]
    root.name = "hips"
    root.head = (0, 0, 0.58)
    root.tail = (0, 0, 0.72)

    def bone(name, parent, head, tail):
        b = e.new(name)
        b.parent = e[parent]
        b.use_connect = False
        b.head = head
        b.tail = tail
        return b

    scale = 1.0
    bone("spine", "hips", (0, 0, 0.72 * scale), (0, 0, 0.95 * scale))
    bone("chest", "spine", (0, 0, 0.95 * scale), (0, 0, 1.18 * scale))
    bone("neck", "chest", (0, 0, 1.18 * scale), (0, 0, 1.26 * scale))
    bone("head", "neck", (0, 0, 1.26 * scale), (0, 0, 1.44 * scale))
    bone("shoulder.L", "chest", (-0.09, 0, 1.14 * scale), (-0.24, 0, 1.16 * scale))
    bone("upper_arm.L", "shoulder.L", (-0.24, 0, 1.16 * scale), (-0.40, 0, 0.92 * scale))
    bone("lower_arm.L", "upper_arm.L", (-0.40, 0, 0.92 * scale), (-0.52, 0, 0.70 * scale))
    bone("hand.L", "lower_arm.L", (-0.52, 0, 0.70 * scale), (-0.58, 0, 0.62 * scale))
    bone("shoulder.R", "chest", (0.09, 0, 1.14 * scale), (0.24, 0, 1.16 * scale))
    bone("upper_arm.R", "shoulder.R", (0.24, 0, 1.16 * scale), (0.40, 0, 0.92 * scale))
    bone("lower_arm.R", "upper_arm.R", (0.40, 0, 0.92 * scale), (0.52, 0, 0.70 * scale))
    bone("hand.R", "lower_arm.R", (0.52, 0, 0.70 * scale), (0.58, 0, 0.62 * scale))
    bone("thigh.L", "hips", (-0.07, 0, 0.58 * scale), (-0.08, 0, 0.32 * scale))
    bone("shin.L", "thigh.L", (-0.08, 0, 0.32 * scale), (-0.08, 0, 0.06 * scale))
    bone("foot.L", "shin.L", (-0.08, 0, 0.06 * scale), (-0.02, 0, 0.02 * scale))
    bone("thigh.R", "hips", (0.07, 0, 0.58 * scale), (0.08, 0, 0.32 * scale))
    bone("shin.R", "thigh.R", (0.08, 0, 0.32 * scale), (0.08, 0, 0.06 * scale))
    bone("foot.R", "shin.R", (0.08, 0, 0.06 * scale), (0.02, 0, 0.02 * scale))
    bone("scarf", "chest", (0, 0.05, 1.20 * scale), (0.14, 0.10, 1.06 * scale))
    bpy.ops.object.mode_set(mode="OBJECT")
    return arm


def build_body(arm):
    """Meshes parented to the rig with automatic weights. Silhouette-first:
    the one owned color (emerald body + gold vest panel), ink joints,
    ivory head — the 2D film's identity, now in 3D."""
    m_ink = flat_mat("MD_ink", INK, 0.55)
    m_tee = flat_mat("MD_tee", TEE, 0.62)
    m_gold = flat_mat("MD_gold", GOLD, 0.42, spec=0.35)
    m_gd = flat_mat("MD_golddeep", GOLD_DEEP, 0.5)
    m_head = flat_mat("MD_head", IVORY, 0.5)
    m_glass = flat_mat("MD_glass", INK, 0.35)

    parts = []
    # torso — the vest panel gold, tee dark beneath (two stacked capsules)
    parts.append(add_capsule("vest", 0.122, 0.30, m_gold, loc=(0, 0.001, 0.92)))
    # the tee survives as the crew-neck collar band (the 2D host's dark collar)
    parts.append(add_capsule("collar", 0.052, 0.05, m_tee, loc=(0, 0.02, 1.10)))
    # hips block
    parts.append(add_capsule("hips", 0.10, 0.10, m_ink, loc=(0, 0, 0.62)))
    # head — squashed sphere (egg) + glasses + eyes
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.155, location=(0, 0, 1.40), segments=24, ring_count=16)
    head = bpy.context.active_object
    head.name = "headMesh"
    head.scale = (0.88, 0.86, 1.0)
    bpy.ops.object.transform_apply(scale=True)
    head.data.materials.append(m_head)
    parts.append(head)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.058, minor_radius=0.010, location=(0.082, 0.115, 1.40))
    gl = bpy.context.active_object
    gl.name = "glassesR"
    gl.data.materials.append(m_glass)
    parts.append(gl)
    bpy.ops.mesh.primitive_torus_add(major_radius=0.058, minor_radius=0.010, location=(-0.082, 0.115, 1.40))
    gl2 = bpy.context.active_object
    gl2.name = "glassesL"
    gl2.data.materials.append(m_glass)
    parts.append(gl2)
    bpy.ops.mesh.primitive_cylinder_add(radius=0.010, depth=0.045, location=(0.0, 0.115, 1.40), rotation=(0, 1.5707963, 0))
    br = bpy.context.active_object
    br.name = "glassesBridge"
    br.data.materials.append(m_glass)
    parts.append(br)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.022, location=(0.055, 0.13, 1.395), segments=12, ring_count=8)
    eye = bpy.context.active_object
    eye.name = "eyeR"
    eye.data.materials.append(m_ink)
    parts.append(eye)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=0.022, location=(-0.055, 0.13, 1.395), segments=12, ring_count=8)
    eye2 = bpy.context.active_object
    eye2.name = "eyeL"
    eye2.data.materials.append(m_ink)
    parts.append(eye2)
    # scarf — knot + tail (parented to the scarf bone for follow-through)
    parts.append(add_capsule("scarfKnot", 0.045, 0.02, m_gold, loc=(0.02, 0.06, 1.19)))
    tail = add_capsule("scarfTail", 0.028, 0.16, m_gold, loc=(0.10, 0.07, 1.10), rot=(0.5, 0.35, 0))
    parts.append(tail)
    # limbs — capsules along the rest bones
    for side in ("L", "R"):
        sx = -1 if side == "L" else 1
        parts.append(add_capsule(f"upper_arm_{side}", 0.032, 0.20, m_ink, loc=(sx * 0.32, 0, 1.04)))
        parts.append(add_capsule(f"lower_arm_{side}", 0.028, 0.20, m_ink, loc=(sx * 0.46, 0, 0.81)))
        parts.append(add_capsule(f"hand_{side}", 0.040, 0.02, m_ink, loc=(sx * 0.55, 0, 0.66)))
        parts.append(add_capsule(f"thigh_{side}", 0.045, 0.24, m_ink, loc=(sx * 0.075, 0, 0.45)))
        parts.append(add_capsule(f"shin_{side}", 0.038, 0.24, m_ink, loc=(sx * 0.08, 0, 0.19)))
        parts.append(add_capsule(f"shoe_{side}", 0.045, 0.10, m_ink, loc=(sx * 0.05, 0.02, 0.035)))
    # the ingot briefcase — the film's owned object on the far hand
    bpy.ops.mesh.primitive_cube_add(size=1, location=(0.62, 0.06, 0.60))
    case = bpy.context.active_object
    case.name = "ingotCase"
    case.scale = (0.16, 0.06, 0.12)
    case.data.materials.append(m_gd)
    parts.append(case)
    bpy.ops.object.transform_apply(scale=True)

    # parent everything with automatic weights
    bpy.ops.object.select_all(action="DESELECT")
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="OBJECT")
    for p in parts:
        p.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    return parts


def build_stage():
    """Champagne-paper stage: floor plane + back wall + the 3D bar chart the
    MD points at (the data he presents)."""
    m_paper = flat_mat("paper", PAPER, 0.85, spec=0.05)
    m_ink = flat_mat("stage_ink", INK, 0.6)
    m_gold = flat_mat("bar_gold", GOLD_DEEP, 0.4, spec=0.3)
    m_up = flat_mat("bar_up", TEE, 0.5)
    m_down = flat_mat("bar_down", OXBLOOD, 0.5)
    m_plate = flat_mat("plate_ivory", IVORY, 0.5)

    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 0, 0))
    floor = bpy.context.active_object
    floor.name = "Floor"
    floor.data.materials.append(m_paper)
    bpy.ops.mesh.primitive_plane_add(size=8, location=(0, 3.2, 1.6), rotation=(math.pi / 2, 0, 0))
    wall = bpy.context.active_object
    wall.name = "Wall"
    wall.data.materials.append(flat_mat("wall_paper", (0.905, 0.871, 0.796, 1.0), 0.9, spec=0.03))

    # the 3D bar chart — three slabs that rise (f2 data, animated below)
    bars = []
    specs = [("barA", 1.30, 0.55, m_up, 42), ("barB", 1.58, 0.86, m_down, 68), ("barC", 1.86, 1.10, m_gold, 88)]
    for name, bx, h, mat, kf in specs:
        # the cube's mesh is shifted so its BOTTOM sits on the object origin
        # (verts z 0..1); the object is then PLACED at the bar's floor point.
        # scale-z animation grows the bar UP from the floor. No
        # transform_apply — that would bake the location into the mesh and
        # re-origin the object to the world origin (the sliver bug).
        bpy.ops.mesh.primitive_cube_add(size=1, location=(0, 0, 0))
        b = bpy.context.active_object
        b.name = name
        bpy.ops.object.mode_set(mode="EDIT")
        bpy.ops.mesh.select_all(action="SELECT")
        bpy.ops.transform.translate(value=(0, 0, 0.5))
        bpy.ops.object.mode_set(mode="OBJECT")
        b.location = (bx, 1.15, 0.0)
        b.scale = (0.10, 0.10, 0.01)
        b.data.materials.append(mat)
        bars.append((b, h, kf))
    # the verdict plate on the wall behind the chart
    bpy.ops.mesh.primitive_cube_add(size=1, location=(1.58, 1.15, 0.012))
    ped = bpy.context.active_object
    ped.name = "chartPedestal"
    ped.scale = (0.72, 0.22, 0.012)
    ped.data.materials.append(flat_mat("pedestal", (0.96, 0.93, 0.86, 1.0), 0.6))
    bpy.ops.mesh.primitive_cube_add(size=1, location=(1.58, 2.55, 1.42))
    plate = bpy.context.active_object
    plate.name = "verdictPlate"
    plate.scale = (0.66, 0.03, 0.34)
    plate.data.materials.append(m_plate)
    plate.location.z = 0.9  # starts low; rises with the reveal (keys below)
    plate.hide_render = True
    plate["reveal_frame"] = 132
    return bars, plate


def key(obj, frame, loc=None, rot=None, scale=None):
    if loc is not None:
        obj.location = loc
        obj.keyframe_insert("location", frame=frame)
    if rot is not None:
        obj.rotation_euler = rot
        obj.keyframe_insert("rotation_euler", frame=frame)
    if scale is not None:
        obj.scale = scale
        obj.keyframe_insert("scale", frame=frame)


def key_bone(rig, name, frame, rot=None, loc=None):
    pb = rig.pose.bones[name]
    if rot is not None:
        pb.rotation_euler = rot
        pb.keyframe_insert("rotation_euler", frame=frame)
    if loc is not None:
        pb.location = loc
        pb.keyframe_insert("location", frame=frame)


R = math.radians


def animate(rig, bars, plate, cam, seconds):
    """The shot, keyframed pose-to-pose on threes (10 fps keys, 30 fps
    render) — walk in, plant, turn, present the data, take, settle."""
    D = int(seconds * FPS)
    # figure root path: walk from x -1.9 to the presenting mark x -0.62
    # walk keys every 8 frames with a stride pattern on the legs
    walk_keys = [1, 16, 32, 48]
    marks = [1.75, 1.25, 0.7, 0.10]
    for f, x in zip(walk_keys, marks):
        key_bone(rig, "hips", f, loc=(x, 0, 0.0), rot=(0, 0, math.pi))
    stride = [0.0, 0.5]
    # stride keys (thighs/shins swing) across the walk window
    for i, f in enumerate(range(1, 49, 4)):
        ph = (i % 4) / 4
        swing = math.sin(ph * math.pi * 2)
        key_bone(rig, "thigh.L", f, rot=(R(-22 * swing), 0, 0))
        key_bone(rig, "shin.L", f, rot=(R(18 + 14 * max(0, -swing)), 0, 0))
        key_bone(rig, "thigh.R", f, rot=(R(22 * swing), 0, 0))
        key_bone(rig, "shin.R", f, rot=(R(18 + 14 * max(0, swing)), 0, 0))
        key_bone(rig, "upper_arm.L", f, rot=(R(28 * swing), 0, R(6)))
        key_bone(rig, "upper_arm.R", f, rot=(R(-28 * swing), 0, R(-6)))
        # hip bob: contact low, pass high
        key_bone(rig, "hips", f, rot=(0, 0, 0), loc=(0, 0, 0.015 * abs(swing) - 0.02))
    # landing squash at f52 (plant) — hips dip, chest compresses, settle f62
    key_bone(rig, "hips", 52, loc=(0.10, 0, -0.05), rot=(0, 0, math.pi))
    key_bone(rig, "spine", 52, rot=(R(6), 0, 0))
    key_bone(rig, "hips", 62, loc=(0.10, 0, 0.0), rot=(0, 0, math.pi))
    key_bone(rig, "spine", 62, rot=(0, 0, 0))
    # feet settle
    for s in ("L", "R"):
        key_bone(rig, f"thigh.{s}", 52, rot=(0, 0, 0))
        key_bone(rig, f"shin.{s}", 52, rot=(R(6), 0, 0))
    # arms settle to rest
    key_bone(rig, "upper_arm.L", 56, rot=(R(8), 0, R(10)))
    key_bone(rig, "lower_arm.L", 56, rot=(R(24), 0, 0))
    key_bone(rig, "upper_arm.R", 56, rot=(R(-8), 0, R(-10)))
    key_bone(rig, "lower_arm.R", 56, rot=(R(-24), 0, 0))
    # anticipation coil f64-76 — the torso winds back before the present
    key_bone(rig, "chest", 76, rot=(R(-5), 0, R(-3)))
    key_bone(rig, "head", 76, rot=(R(3), 0, 0))
    # the strike f88 — near arm swings up toward the chart, head leads
    key_bone(rig, "hips", 88, loc=(0.10, 0, 0.0), rot=(0, 0, math.pi * 0.78))
    key_bone(rig, "head", 88, rot=(R(-6), 0, R(4)))
    key_bone(rig, "upper_arm.R", 88, rot=(R(-96), R(-24), R(18)))
    key_bone(rig, "lower_arm.R", 88, rot=(R(-18), 0, 0))
    key_bone(rig, "chest", 88, rot=(R(4), 0, R(6)))
    # hold the present f96-140 (the bar lands under the fingertip at f108)
    for f in (104, 122, 140):
        key_bone(rig, "upper_arm.R", f, rot=(R(-102), 0, R(-12)))
        key_bone(rig, "lower_arm.R", f, rot=(R(-14), 0, 0))
    # the take at f150 — blink-level recoil (head back, arm pulls in), settle f166
    key_bone(rig, "head", 150, rot=(R(10), 0, R(6)))
    key_bone(rig, "chest", 150, rot=(R(-7), 0, R(-4)))
    key_bone(rig, "upper_arm.R", 150, rot=(R(-72), R(-16), R(10)))
    key_bone(rig, "head", 166, rot=(R(2), 0, R(4)))
    key_bone(rig, "chest", 166, rot=(0, 0, 0))
    key_bone(rig, "hips", 166, loc=(0.10, 0, 0.0), rot=(0, 0, math.pi * 0.88))
    key_bone(rig, "upper_arm.R", 166, rot=(R(-84), R(-18), R(14)))
    key_bone(rig, "lower_arm.R", 166, rot=(R(-20), 0, 0))
    # scarf follow-through rides the walk + the strike (secondary motion keys)
    for i, f in enumerate(range(1, 49, 6)):
        key_bone(rig, "scarf", f, rot=(R(-18 + 14 * math.sin(i * 1.1)), R(8 * math.sin(i * 0.7)), 0))
    key_bone(rig, "scarf", 88, rot=(R(-30), R(6), 0))
    key_bone(rig, "scarf", 104, rot=(R(-8), R(-6), 0))
    key_bone(rig, "scarf", 166, rot=(R(-14), R(2), 0))
    # idle life — one breath cycle after the settle
    key_bone(rig, "chest", 176, rot=(R(1.2), 0, 0))
    key_bone(rig, "chest", 184, rot=(R(-1.2), 0, 0))

    # bars grow under the fingertip (f2 data, staggered 8-frame landings)
    for b, h, kf in bars:
        key(b, 1, scale=(0.10, 0.10, 0.01))
        key(b, kf, scale=(0.10, 0.10, h))
        key(b, kf + 6, scale=(0.10, 0.10, h * 1.12))
        key(b, kf + 14, scale=(0.10, 0.10, h))
    # the verdict plate rises + fades in at f132 (materialise moment)
    plate.hide_render = False
    key(plate, 124, loc=plate.location.copy())
    plate.hide_render = False
    key(plate, 132, loc=(plate.location.x, plate.location.y, 1.42))
    key(plate, 140, loc=(plate.location.x, plate.location.y, 1.36))
    plate.hide_render = False

    # camera — one operator move: a slow dolly-in around the presenting
    # mark, aimed by a Track-To constraint (target = the figure + chart zone)
    bpy.ops.object.empty_add(location=(0.85, 0.0, 0.72))
    tgt = bpy.context.active_object
    tgt.name = "CamTarget"
    tgt.parent = rig
    tgt.parent_type = "BONE"
    tgt.parent_bone = "hips"
    con = cam.constraints.new(type="TRACK_TO")
    con.target = tgt
    con.track_axis = "TRACK_NEGATIVE_Z"
    con.up_axis = "UP_Y"
    key(cam, 1, loc=(2.55, 3.05, 1.72))
    key(cam, int(seconds * FPS * 0.5), loc=(2.35, 2.85, 1.68))
    key(cam, int(seconds * FPS), loc=(2.15, 2.66, 1.64))
    for con in cam.animation_data.action.fcurves:
        for kp in con.keyframe_points:
            kp.interpolation = "BEZIER"
            kp.easing = "EASE_OUT"


def setup_scene(seconds, res_w, res_h, out_dir, engine):
    sc = bpy.context.scene
    sc.render.fps = FPS
    sc.frame_start = 1
    sc.frame_end = max(2, int(seconds * FPS))
    sc.render.resolution_x = res_w
    sc.render.resolution_y = res_h
    sc.render.resolution_percentage = 100
    sc.render.film_transparent = True  # RGBA plates for the 2D composite
    sc.render.image_settings.file_format = "PNG"
    sc.render.image_settings.color_mode = "RGBA"
    sc.render.image_settings.color_depth = "8"
    sc.view_settings.view_transform = "Standard"  # keep the flat-ink palette as authored
    sc.view_settings.exposure = -0.35
    sc.render.filepath = os.path.join(out_dir, "f")

    # world — soft warm paper air (invisible with film_transparent; lights matter)
    world = bpy.data.worlds.get("World") or bpy.data.worlds.new("World")
    sc.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    bg.inputs[0].default_value = (0.93, 0.90, 0.83, 1.0)
    bg.inputs[1].default_value = 0.22

    # THREE-LIGHT setup keyed to the film's ONE-LIGHT law (upper-right key):
    key = bpy.data.lights.new("Key", type="AREA")
    key.energy = 310
    key.size = 3.0
    key.color = (1.0, 0.95, 0.85)
    ko = bpy.data.objects.new("Key", key)
    ko.location = (2.6, -1.8, 3.4)
    ko.rotation_euler = (R(38), R(-14), R(32))
    sc.collection.objects.link(ko)
    fill = bpy.data.lights.new("Fill", type="AREA")
    fill.energy = 55
    fill.size = 4.0
    fill.color = (0.88, 0.92, 1.0)
    fo = bpy.data.objects.new("Fill", fill)
    fo.location = (-3.0, -2.2, 1.6)
    fo.rotation_euler = (R(70), 0, R(-50))
    sc.collection.objects.link(fo)
    rim = bpy.data.lights.new("Rim", type="SPOT")
    rim.energy = 260
    rim.color = (1.0, 0.84, 0.5)  # champagne rim — the gold edge every close-up gets
    rim.spot_size = R(70)
    ro = bpy.data.objects.new("Rim", rim)
    ro.location = (-2.2, 2.2, 2.6)
    ro.rotation_euler = (R(30), 0, R(-52))
    sc.collection.objects.link(ro)

    # engine choice: EEVEE (GPU) -> Cycles GPU -> Cycles CPU
    # EEVEE needs an EGL-capable GPU driver (Kaggle free-GPU sessions have
    # one; CPU-only sessions do not) — probe for a GPU before claiming it.
    chosen = "cycles-cpu"
    has_gpu = False
    try:
        import subprocess

        probe = subprocess.run(["nvidia-smi", "-L"], capture_output=True, timeout=10)
        has_gpu = probe.returncode == 0 and b"GPU" in probe.stdout
    except Exception:
        has_gpu = False
    if engine in ("auto", "eevee") and has_gpu:
        try:
            engines = bpy.types.RenderSettings.bl_rna.properties["engine"].enum_items.keys()
            sc.render.engine = "BLENDER_EEVEE_NEXT" if any("EEVEE_NEXT" in e for e in engines) else "BLENDER_EEVEE"
            chosen = "eevee"
        except Exception as exc:
            print(f"[engine] EEVEE unavailable ({exc}) — falling back to Cycles", file=sys.stderr)
            chosen = "cycles"
    if chosen != "eevee":
        sc.render.engine = "CYCLES"
        # CPU-session budget: 24 samples, 4 bounces; denoise only on GPU
        # (OIDN on CPU roughly doubles the per-frame cost for little gain)
        sc.cycles.samples = 24
        sc.cycles.max_bounces = 4
        sc.cycles.diffuse_bounces = 2
        sc.cycles.glossy_bounces = 2
        sc.cycles.transparent_max_bounces = 4
        pref = bpy.context.preferences.addons["cycles"].preferences
        dev_used = "CPU"
        for dtype in ("OPTIX", "CUDA"):
            try:
                pref.compute_device_type = dtype
                pref.get_devices()
                gpus = [d for d in pref.devices if d.type == dtype]
                if gpus:
                    for d in pref.devices:
                        d.use = d.type in (dtype, "CPU")
                    sc.cycles.device = "GPU"
                    dev_used = dtype
                    break
            except Exception:
                continue
        sc.cycles.use_denoising = dev_used != "CPU"
        if sc.cycles.use_denoising:
            sc.cycles.denoiser = "OPENIMAGEDENOISE"
        chosen = f"cycles-{dev_used.lower()}"
    print(f"[engine] rendering with {chosen}")
    return chosen


def main():
    seconds = float(arg_after("--seconds", 6.0))
    res = arg_after("--res", "960x540")
    out_dir = arg_after("--out-dir", "shot3d_out")
    engine = arg_after("--engine", "auto")
    fps = int(arg_after("--fps", "30"))
    rw, rh = (int(v) for v in res.lower().split("x"))
    os.makedirs(out_dir, exist_ok=True)

    # fresh scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = fps

    arm = build_armature()
    build_body(arm)
    bars, plate = build_stage()
    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 42
    cam = bpy.data.objects.new("Cam", cam_data)
    bpy.context.scene.collection.objects.link(cam)
    bpy.context.scene.camera = cam

    animate(arm, bars, plate, cam, seconds)
    setup_scene(seconds, rw, rh, out_dir, engine)

    sc = bpy.context.scene
    n = sc.frame_end - sc.frame_start + 1
    print(f"[render] {n} frames -> {out_dir}")
    bpy.ops.render.render(animation=True)
    print(f"[done] {n} RGBA plates in {out_dir}")


if __name__ == "__main__":
    main()
