#!/usr/bin/env python3
"""
composite_3d_over_2d.py — alpha-over the Blender 3D plates onto 2D canvas
frames and encode the master, the last step of the hybrid pipeline.

Inputs
  --plates DIR      Blender RGBA PNGs (f%05d.png, from blender_stickman_3d.py)
  --bg DIR|FILE     2D background frames: a directory of f%05d.png/frame
                    PNGs (e.g. the repo engine's render-chunk output) — OR a
                    single PNG (one still reused for the insert, the cheap
                    Kaggle path when the 2D film is not rendered locally)
  --out FILE        MP4 path
  --fps N           frame rate (default 30, must match the plates)
  --scale WxH       output size (default 1920x1080)
  --plate-pos X,Y   where the plate lands on the 2D frame (default center,
                    scaled to fill)

The plate carries its own alpha (film_transparent), so the composite is a
plain alpha-over: the 3D signature shot replaces the 2D scene for the
0.8-1.2 s insert window exactly like src/lib/engine/shot3d.ts does at
render time (that loader draws the plate OVER the 2D scene; captions and
grain composite on top of both).

Hugging Face upload (no token in code — HF_TOKEN comes from the env):
  export HF_TOKEN=...            # Kaggle -> Add-ons -> Secrets
  hf upload <user>/<repo> out.mp4 film-3d-sample.mp4 --repo-type=dataset

USAGE
  python composite_3d_over_2d.py --plates plates/hook --bg bg_still.png \
      --out out/hook-sample.mp4 --fps 30 --scale 1920x1080
"""
import argparse
import os
import shutil
import subprocess
import sys
import tempfile

from PIL import Image


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--plates", required=True)
    ap.add_argument("--bg", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--scale", default="1920x1080")
    ap.add_argument("--plate-pos", default=None, help="X,Y in output px; default centered")
    ap.add_argument("--keep-frames", action="store_true")
    args = ap.parse_args()

    W, H = (int(v) for v in args.scale.lower().split("x"))
    plates = sorted(f for f in os.listdir(args.plates) if f.endswith(".png"))
    if not plates:
        sys.exit(f"no PNG plates in {args.plates}")
    print(f"[composite] {len(plates)} plates -> {args.out} @ {args.fps}fps {W}x{H}")

    # the 2D background: one still or a frame directory
    if os.path.isdir(args.bg):
        bgs = sorted(f for f in os.listdir(args.bg) if f.endswith(".png"))
        bg_first = os.path.join(args.bg, bgs[0])
    else:
        bg_first = args.bg
    bg = Image.open(bg_first).convert("RGB")
    if bg.size != (W, H):
        bg = bg.resize((W, H), Image.LANCZOS)

    plate = Image.open(os.path.join(args.plates, plates[0])).convert("RGBA")
    pw = W  # the plate fills the frame width (960x540 renders at 2x)
    ph = round(plate.height * pw / plate.width)
    if ph > H:
        ph = H
        pw = round(plate.width * ph / plate.height)
    if args.plate_pos:
        px, py = (int(v) for v in args.plate_pos.split(","))
    else:
        px, py = (W - pw) // 2, (H - ph) // 2

    tmp = tempfile.mkdtemp(prefix="comp3d_")
    try:
        for i, name in enumerate(plates):
            frame = bg.copy()
            p = Image.open(os.path.join(args.plates, name)).convert("RGBA")
            p = p.resize((pw, ph), Image.LANCZOS)
            frame.paste(p, (px, py), p)
            frame.save(os.path.join(tmp, f"f{i:05d}.png"), compress_level=1)
        # PNG sequence -> H.264 (yuv420p for platform compatibility)
        cmd = [
            "ffmpeg", "-y", "-v", "error", "-framerate", str(args.fps),
            "-i", os.path.join(tmp, "f%05d.png"),
            "-c:v", "libx264", "-preset", "medium", "-crf", "18",
            "-pix_fmt", "yuv420p", "-movflags", "+faststart", args.out,
        ]
        subprocess.run(cmd, check=True)
        print(f"[composite] wrote {args.out}")
    finally:
        if args.keep_frames:
            print(f"[composite] frames kept in {tmp}")
        else:
            shutil.rmtree(tmp, ignore_errors=True)


if __name__ == "__main__":
    main()
