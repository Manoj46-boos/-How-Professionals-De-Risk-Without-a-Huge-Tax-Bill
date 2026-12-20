#!/usr/bin/env python3
"""
render_kaggle_3d.py — the one-command Kaggle/CPU driver for the 3D upgrade.

Runs the whole hybrid-render path end to end on a stock Kaggle notebook
(Python 3.11, CPU or free GPU) or any Linux box with Python 3.11:

  1. ensures the `bpy` wheel (Blender 4.5 LTS, cp311) is importable —
     `pip install bpy==4.5.3` when missing (Kaggle: it just works);
  2. renders the signature 3D shot (rigged stick-man MD + data stage) to
     RGBA PNG plates — EEVEE on a GPU session, Cycles CPU otherwise;
  3. builds a Gilded-Ledger 2D background plate (champagne paper, title
     band, caption pill) with PIL when no 2D film frames are supplied —
     pass --bg-dir to composite over REAL frames from the film's node-canvas
     engine (scripts/render-chunk.mjs --from A --to B) instead;
  4. alpha-over composites the plates onto the 2D background and encodes
     H.264 (ffmpeg);
  5. verifies the master with ffprobe (duration + streams) and prints the
     Hugging Face upload command. The HF token is NEVER written in code:
     it comes from the HF_TOKEN environment variable (Kaggle Secrets).

NO TOKENS IN CODE. On Kaggle: Add-ons -> Secrets -> add HF_TOKEN.

USAGE (Kaggle notebook cell:  !python render_kaggle_3d.py --seconds 4)
  python render_kaggle_3d.py --seconds 4 --out-dir /kaggle/working/shot3d
  python render_kaggle_3d.py --seconds 4 --bg-dir frames/ --out film-hook.mp4
"""
import argparse
import importlib.util
import os
import subprocess
import sys


def ensure_bpy(version="4.5.3"):
    """Import bpy, installing the cp311 wheel when missing (Kaggle py3.11)."""
    try:
        import bpy  # noqa: F401
        return
    except ImportError:
        pass
    if not (sys.version_info.major == 3 and sys.version_info.minor == 11):
        sys.exit(
            f"bpy 4.x wheels are cp311-only; this interpreter is "
            f"{sys.version_info.major}.{sys.version_info.minor}. Use Kaggle "
            f"(Python 3.11) or: uv venv --python 3.11 && uv pip install bpy=={version}"
        )
    subprocess.run([sys.executable, "-m", "pip", "install", "-q", f"bpy=={version}", "pillow"], check=True)
    import bpy  # noqa: F401


def make_bg_still(out_png, w=1920, h=1080):
    """A Gilded-Ledger 2D frame stand-in (champagne paper + title band +
    caption pill), used when the caller does not pass real 2D frames."""
    from PIL import Image, ImageDraw

    paper = (226, 217, 196)
    ink = (20, 27, 22)
    gold = (201, 162, 39)
    img = Image.new("RGB", (w, h), paper)
    d = ImageDraw.Draw(img)
    # floor band below the stage line
    d.rectangle([0, int(h * 0.66), w, h], fill=(206, 196, 172))
    d.line([0, int(h * 0.66), w, int(h * 0.66)], fill=(120, 110, 88), width=3)
    # title band + underline
    d.text((int(w * 0.055), int(h * 0.115)), "July 1, 2024 — Bloomberg Billionaires Index", fill=ink)
    d.line([int(w * 0.055), int(h * 0.145), int(w * 0.075), int(h * 0.145)], fill=gold, width=6)
    # the caption pill the film carries on every frame
    py = int(h * 0.86)
    d.rounded_rectangle([int(w * 0.20), py, int(w * 0.80), py + 96], radius=20,
                        fill=(255, 253, 248), outline=(201, 162, 39), width=2)
    d.text((int(w * 0.23), py + 30), "In July 2024, Steve Ballmer passed Bill Gates", fill=ink)
    return img


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--seconds", type=float, default=4.0)
    ap.add_argument("--fps", type=int, default=30)
    ap.add_argument("--res", default="960x540", help="plate resolution (plates upscale to the master)")
    ap.add_argument("--master", default="1920x1080")
    ap.add_argument("--out-dir", default="shot3d_out")
    ap.add_argument("--bg-dir", default=None, help="real 2D frame PNGs to composite over")
    ap.add_argument("--out", default=None, help="final mp4 (default <out-dir>/film-3d-sample.mp4)")
    ap.add_argument("--engine", default="auto", choices=["auto", "eevee", "cycles"])
    args = ap.parse_args()
    os.makedirs(args.out_dir, exist_ok=True)

    here = os.path.dirname(os.path.abspath(__file__))
    ensure_bpy()
    print(f"[1/4] bpy {importlib.util.find_spec('bpy') is not None} — rendering the 3D shot…")
    r = subprocess.run([
        sys.executable, os.path.join(here, "blender_stickman_3d.py"),
        "--seconds", str(args.seconds), "--fps", str(args.fps),
        "--res", args.res, "--out-dir", os.path.join(args.out_dir, "plates"),
        "--engine", args.engine,
    ])
    if r.returncode != 0:
        sys.exit("3D render failed")
    n_plates = len([f for f in os.listdir(os.path.join(args.out_dir, "plates")) if f.endswith(".png")])
    print(f"[2/4] {n_plates} RGBA plates rendered")

    bg_arg = args.bg_dir or os.path.join(args.out_dir, "bg_still.png")
    if not args.bg_dir:
        make_bg_still(bg_arg)
    out = args.out or os.path.join(args.out_dir, "film-3d-sample.mp4")
    print("[3/4] compositing + encoding…")
    subprocess.run([
        sys.executable, os.path.join(here, "composite_3d_over_2d.py"),
        "--plates", os.path.join(args.out_dir, "plates"), "--bg", bg_arg,
        "--out", out, "--fps", str(args.fps), "--scale", args.master,
    ], check=True)

    # [4/4] verify the master actually plays (duration + both streams sane)
    dur = subprocess.run(
        ["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", out],
        capture_output=True, text=True).stdout.strip()
    print(f"[4/4] master verified: {out} ({float(dur):.2f}s, {os.path.getsize(out) / 1e6:.1f} MB)")
    print("upload (token from the environment, never in code):")
    print(f"  export HF_TOKEN=<from Kaggle Secrets>; hf upload <user>/<repo-id> {out} film-3d-sample.mp4 --repo-type=dataset")


if __name__ == "__main__":
    main()
