#!/usr/bin/env python3
"""
Finding Home — QR Code + RERA Batch Image Processor
=====================================================
Generates QR codes, overlays RERA labels, and exports
web PNG, print TIFF, and thumbnail JPEG for each project image.

Requirements:
    pip install qrcode[pil] Pillow pyzbar

Usage:
    python generate_qr_rera.py

Outputs land in:  ./qr_rera_output/
Manifest:         ./qr_rera_output/qr_rera_manifest.csv
QA Report:        ./qr_rera_output/qa_report.txt
"""

import csv
import os
import sys
import textwrap
import time
from io import BytesIO
from pathlib import Path

# ── Dependency check ──────────────────────────────────────────────
try:
    import qrcode
    from qrcode.constants import ERROR_CORRECT_H
    from PIL import Image, ImageDraw, ImageFont, ImageFilter
except ImportError as e:
    sys.exit(
        f"\n[ERROR] Missing dependency: {e}\n"
        "Install with:  pip install qrcode[pil] Pillow pyzbar\n"
    )

try:
    from pyzbar import pyzbar
    PYZBAR_AVAILABLE = True
except ImportError:
    PYZBAR_AVAILABLE = False
    print("[WARN] pyzbar not available — QR scan-check will be skipped. "
          "Install with: pip install pyzbar")

# ── Constants ─────────────────────────────────────────────────────
GOLD           = "#C69A47"
NEAR_BLACK     = "#060606"
GOLD_RGB       = (198, 154, 71)
NEAR_BLACK_RGB = (6,   6,   6)
MATTE_BG_RGBA  = (6, 6, 6, 235)          # 92% opacity

IMAGES_DIR = Path("images")
DATA_CSV   = Path("project_data.csv")
OUTPUT_DIR = Path("qr_rera_output")
OUTPUT_DIR.mkdir(exist_ok=True)

PRINT_DPI = 300
MIN_SHORT_EDGE = 1600                     # pixels; upscale below this

# ── Font loader ───────────────────────────────────────────────────
def load_font(size: int) -> ImageFont.ImageFont:
    """Try Montserrat, then common Windows system fonts, then default."""
    candidates = [
        "Montserrat-SemiBold.ttf",
        "Montserrat-Regular.ttf",
        "C:/Windows/Fonts/arialbd.ttf",   # Arial Bold — similar weight
        "C:/Windows/Fonts/arial.ttf",
        "C:/Windows/Fonts/segoeui.ttf",
    ]
    for path in candidates:
        try:
            return ImageFont.truetype(path, size)
        except (IOError, OSError):
            pass
    return ImageFont.load_default()

FONT_NAME = "Montserrat (fallback: Arial/Segoe)" 

# ── QR generator ─────────────────────────────────────────────────
def make_qr_image(url: str, module_color_rgb: tuple, size_px: int) -> Image.Image:
    """Return a square RGBA PIL image of the QR code."""
    qr = qrcode.QRCode(
        error_correction=ERROR_CORRECT_H,
        box_size=10,
        border=4,          # 4-module quiet zone
    )
    qr.add_data(url)
    qr.make(fit=True)
    qr_img = qr.make_image(
        fill_color=module_color_rgb,
        back_color=(0, 0, 0, 0),   # transparent background
        image_factory=qrcode.image.pil.PilImage,
    ).convert("RGBA")
    qr_img = qr_img.resize((size_px, size_px), Image.LANCZOS)
    return qr_img

# ── Contrast helper ───────────────────────────────────────────────
def sample_brightness(img: Image.Image, bbox) -> float:
    """Return average luminance (0–1) in the bounding box region."""
    x1, y1, x2, y2 = bbox
    region = img.crop((x1, y1, x2, y2)).convert("L")
    pixels = list(region.getdata())
    return sum(pixels) / (len(pixels) * 255) if pixels else 0.5

# ── QR scanner ───────────────────────────────────────────────────
def scan_qr(img: Image.Image, expected_url: str) -> bool:
    """Return True if decoded URL matches expected_url."""
    if not PYZBAR_AVAILABLE:
        return True   # skip check
    codes = pyzbar.decode(img.convert("RGB"))
    for code in codes:
        if code.data.decode("utf-8").strip() == expected_url.strip():
            return True
    return False

# ── Text bounding box helper ──────────────────────────────────────
def text_size(draw: ImageDraw.ImageDraw, text: str, font) -> tuple:
    """Return (width, height) of text using PIL draw."""
    bbox = draw.textbbox((0, 0), text, font=font)
    return bbox[2] - bbox[0], bbox[3] - bbox[1]

# ── Main composite ────────────────────────────────────────────────
def process_image(row: dict, qa_notes: list) -> dict:
    slug        = row["project_slug"].strip()
    filename    = row["image_filename"].strip()
    url         = row["project_url"].strip()
    rera        = row["rera_number"].strip()

    src_path = IMAGES_DIR / filename
    if not src_path.exists():
        qa_notes.append(f"[MISSING FILE] {filename} — skipped.")
        return {
            "project_slug": slug, "original_filename": filename,
            "output_web": "", "output_print": "", "output_thumb": "",
            "project_url": url, "rera_number": rera,
            "qr_status": "MISSING_FILE", "notes": "Source image not found",
            "font": FONT_NAME, "gold_hex": GOLD, "black_hex": NEAR_BLACK,
        }

    # ── Load base image ──────────────────────────────────────────
    base = Image.open(src_path).convert("RGBA")
    upscaled = False
    min_dim  = min(base.size)
    if min_dim < MIN_SHORT_EDGE:
        scale  = MIN_SHORT_EDGE / min_dim
        new_w  = int(base.width  * scale)
        new_h  = int(base.height * scale)
        base   = base.resize((new_w, new_h), Image.LANCZOS)
        upscaled = True
        qa_notes.append(f"[UPSCALED] {filename} upscaled to {new_w}×{new_h}.")

    W, H = base.size

    # ── QR sizing ────────────────────────────────────────────────
    qr_size = int(W * 0.12)           # 12% of width
    qr_max  = int(W * 0.18)

    # ── Placement: bottom-right, inset 4% ───────────────────────
    pad_x   = int(W * 0.04)
    pad_y   = int(H * 0.04)
    rera_label = f"RERA No: {rera}"
    font_size  = max(int(H * 0.035), 14)
    font       = load_font(font_size)

    # ── Brightness check in placement zone ──────────────────────
    probe_bbox = (W - pad_x - qr_size, H - pad_y - qr_size - font_size - 8,
                  W - pad_x, H - pad_y)
    brightness = sample_brightness(base, probe_bbox)
    use_box    = brightness > 0.6   # use matte box on light bg
    qr_color   = NEAR_BLACK_RGB if brightness > 0.5 else NEAR_BLACK_RGB
    text_color = GOLD_RGB

    # ── Generate QR ─────────────────────────────────────────────
    qr_img = make_qr_image(url, qr_color, qr_size)

    # ── Build composited layer ───────────────────────────────────
    composite = base.copy()

    def draw_overlay(qr_s: int) -> tuple:
        """Place QR + RERA label; return (composite, qr_x, qr_y)."""
        c        = base.copy()
        draw     = ImageDraw.Draw(c)
        qr_i     = make_qr_image(url, qr_color, qr_s)
        fw, fh   = text_size(draw, rera_label, font)

        if use_box:
            box_pad = int(qr_s * 0.12)
            box_w   = qr_s  + 2 * box_pad
            box_h   = qr_s  + 2 * box_pad + fh + 8
            bx      = W - pad_x - box_w
            by      = H - pad_y - box_h

            # Draw matte-black rounded rect
            overlay = Image.new("RGBA", (box_w, box_h), (0, 0, 0, 0))
            od      = ImageDraw.Draw(overlay)
            radius  = int(box_w * 0.08)
            od.rounded_rectangle([(0, 0), (box_w - 1, box_h - 1)],
                                  radius=radius, fill=MATTE_BG_RGBA,
                                  outline=GOLD_RGB, width=max(2, int(qr_s * 0.015)))
            c.alpha_composite(overlay, (bx, by))

            # QR inside box
            qr_x = bx + box_pad
            qr_y = by + box_pad
            c.alpha_composite(qr_i, (qr_x, qr_y))

            # RERA label below QR inside box
            tx = bx + (box_w - fw) // 2
            ty = qr_y + qr_s + 4
            draw.text((tx + 1, ty + 1), rera_label, font=font, fill=(0, 0, 0, 180))
            draw.text((tx, ty), rera_label, font=font, fill=text_color)
        else:
            qr_x = W - pad_x - qr_s
            qr_y = H - pad_y - qr_s

            # Drop shadow
            shadow = Image.new("RGBA", (qr_s + 20, qr_s + 20), (0, 0, 0, 0))
            sd     = ImageDraw.Draw(shadow)
            sd.rectangle([(10, 10), (qr_s + 10, qr_s + 10)], fill=(0, 0, 0, 60))
            shadow = shadow.filter(ImageFilter.GaussianBlur(6))
            c.alpha_composite(shadow, (qr_x - 10, qr_y + 6 - 10))
            c.alpha_composite(qr_i, (qr_x, qr_y))

            # RERA label above QR, center-aligned
            tx = qr_x + (qr_s - fw) // 2
            ty = qr_y - fh - 6
            # Pill background for legibility
            pill_pad = 6
            pill_l   = Image.new("RGBA", (fw + pill_pad * 2, fh + pill_pad), (0, 0, 0, 0))
            pd_      = ImageDraw.Draw(pill_l)
            pd_.rounded_rectangle([(0, 0), (fw + pill_pad * 2 - 1, fh + pill_pad - 1)],
                                   radius=6, fill=(6, 6, 6, 200))
            c.alpha_composite(pill_l, (tx - pill_pad, ty - pill_pad // 2))
            draw.text((tx, ty), rera_label, font=font, fill=text_color)

        return c, qr_x, qr_y

    composite, qr_x, qr_y = draw_overlay(qr_size)

    # ── Scannability check + retry ───────────────────────────────
    qr_status = "OK"
    notes_list = []
    if upscaled:
        notes_list.append("UPSCALED")

    ok = scan_qr(composite, url)
    if not ok and PYZBAR_AVAILABLE:
        # Retry 1: increase QR size by 15%
        bigger = min(int(qr_size * 1.15), qr_max)
        composite, qr_x, qr_y = draw_overlay(bigger)
        ok = scan_qr(composite, url)
        notes_list.append(f"QR_ENLARGED_TO_{bigger}px")
        if not ok:
            # Retry 2: force box mode
            global use_box
            use_box = True
            composite, qr_x, qr_y = draw_overlay(bigger)
            ok = scan_qr(composite, url)
            notes_list.append("BOX_FORCED")
        if not ok:
            qr_status = "SCAN_FAIL"
            notes_list.append("MANUAL_VERIFY_REQUIRED")
            qa_notes.append(f"[SCAN_FAIL] {filename} — QR could not be verified. "
                            "Recommend manual check with QR reader app.")

    # ── Web PNG output ───────────────────────────────────────────
    web_filename  = f"{slug}_qr_rera_web.png"
    web_path      = OUTPUT_DIR / web_filename
    web_out = composite.convert("RGB")
    web_out.save(web_path, "PNG", optimize=True)

    # ── Thumbnail JPEG ───────────────────────────────────────────
    thumb_filename = f"{slug}_qr_rera_thumb.jpg"
    thumb_path     = OUTPUT_DIR / thumb_filename
    thumb = composite.convert("RGB").copy()
    thumb.thumbnail((1200, 1200), Image.LANCZOS)
    thumb.save(thumb_path, "JPEG", quality=90)

    # ── Print TIFF (CMYK, 300 DPI) ───────────────────────────────
    print_filename = f"{slug}_qr_rera_print.tif"
    print_path     = OUTPUT_DIR / print_filename
    try:
        print_img = composite.convert("RGB").convert("CMYK")
        print_img.save(print_path, "TIFF", dpi=(PRINT_DPI, PRINT_DPI),
                       compression="tiff_lzw")
        notes_list.append("PRINT_CMYK_OK")
    except Exception as e:
        notes_list.append(f"PRINT_WARN:{e}")

    qa_notes.append(f"[OK] {filename} → web: {web_filename}, thumb: {thumb_filename}, "
                    f"print: {print_filename}. QR: {qr_status}.")

    notes_str = "; ".join(notes_list) if notes_list else "—"
    return {
        "project_slug": slug,
        "original_filename": filename,
        "output_web": str(web_path),
        "output_print": str(print_path),
        "output_thumb": str(thumb_path),
        "project_url": url,
        "rera_number": rera,
        "qr_status": qr_status,
        "notes": notes_str,
        "font": FONT_NAME,
        "gold_hex": GOLD,
        "black_hex": NEAR_BLACK,
    }

# ── Entry point ───────────────────────────────────────────────────
def main():
    if not DATA_CSV.exists():
        sys.exit(f"[ERROR] {DATA_CSV} not found. "
                 "Create it with columns: project_slug, image_filename, project_url, rera_number")

    rows = []
    with open(DATA_CSV, newline="", encoding="utf-8") as f:
        reader = csv.DictReader(f)
        for row in reader:
            rows.append(row)

    manifest  = []
    qa_notes  = []
    start     = time.time()

    print(f"\n{'='*60}")
    print("  Finding Home — QR + RERA Batch Processor")
    print(f"{'='*60}")
    print(f"  Images folder : {IMAGES_DIR.resolve()}")
    print(f"  Output folder : {OUTPUT_DIR.resolve()}")
    print(f"  Projects found: {len(rows)}")
    print(f"{'='*60}\n")

    for i, row in enumerate(rows, 1):
        slug = row.get("project_slug", "?").strip()
        fn   = row.get("image_filename", "?").strip()
        print(f"[{i}/{len(rows)}] Processing: {fn} ({slug})")

        # Skip rows with missing required data
        if not row.get("project_url", "").strip() or not row.get("rera_number", "").strip():
            print(f"  ⚠  MISSING_DATA — skipped.")
            qa_notes.append(f"[MISSING_DATA] {fn} — project_url or rera_number empty.")
            manifest.append({
                "project_slug": slug, "original_filename": fn,
                "output_web": "", "output_print": "", "output_thumb": "",
                "project_url": row.get("project_url", ""),
                "rera_number": row.get("rera_number", ""),
                "qr_status": "MISSING_DATA", "notes": "project_url or rera_number blank",
                "font": FONT_NAME, "gold_hex": GOLD, "black_hex": NEAR_BLACK,
            })
            continue

        result = process_image(row, qa_notes)
        manifest.append(result)
        print(f"  ✓  QR status: {result['qr_status']}  | notes: {result['notes']}")

    elapsed = time.time() - start

    # ── Write CSV manifest ───────────────────────────────────────
    manifest_path  = OUTPUT_DIR / "qr_rera_manifest.csv"
    fieldnames = ["project_slug", "original_filename", "output_web", "output_print",
                  "output_thumb", "project_url", "rera_number",
                  "qr_status", "notes", "font", "gold_hex", "black_hex"]
    with open(manifest_path, "w", newline="", encoding="utf-8") as f:
        writer = csv.DictWriter(f, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(manifest)

    # ── Write QA report ──────────────────────────────────────────
    qa_path = OUTPUT_DIR / "qa_report.txt"
    scan_fails = [r for r in manifest if r["qr_status"] == "SCAN_FAIL"]
    with open(qa_path, "w", encoding="utf-8") as f:
        f.write("Finding Home — QR + RERA Batch QA Report\n")
        f.write(f"Generated: {time.strftime('%Y-%m-%d %H:%M:%S')}\n")
        f.write(f"Processing time: {elapsed:.1f}s\n")
        f.write("=" * 60 + "\n\n")
        f.write("NOTES:\n")
        for note in qa_notes:
            f.write(f"  {note}\n")
        if scan_fails:
            f.write("\nSCAN FAILURES (manual fix required):\n")
            for r in scan_fails:
                f.write(f"  {r['original_filename']} — {r['notes']}\n")
                f.write(f"    URL: {r['project_url']}\n")
                f.write("    Suggested action: increase QR module size or use darker image area.\n")
        else:
            f.write("\nAll QR codes verified successfully (or pyzbar not installed for auto-check).\n")

    print(f"\n{'='*60}")
    print(f"  Done! Processed {len(rows)} projects in {elapsed:.1f}s")
    print(f"  Output folder : {OUTPUT_DIR.resolve()}")
    print(f"  Manifest      : {manifest_path.resolve()}")
    print(f"  QA Report     : {qa_path.resolve()}")
    print(f"  Scan failures : {len(scan_fails)}")
    print(f"{'='*60}\n")

    if not PYZBAR_AVAILABLE:
        print("  NOTE: pyzbar not installed — QR scannability was NOT auto-verified.")
        print("  Install with: pip install pyzbar")
        print("  Then re-run this script for full QA check.\n")


if __name__ == "__main__":
    main()
