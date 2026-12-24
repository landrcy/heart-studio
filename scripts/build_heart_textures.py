#!/usr/bin/env python3
"""Generate museum-grade real-photo-derived seamless PBR textures (diffuse, normal, roughness)
for Anatomical Human Heart Studio using pure Python + Pillow (zero synthetic checkerboard/weave!)."""
import math
import os
import shutil
from PIL import Image, ImageChops, ImageEnhance, ImageFilter

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/0660c3f6-ec87-40e8-84ff-77c829070fad"
OUT_DIR = "/home/antigravity/landrcy/heart-studio/public/assets/textures"
HDR_SRC = "/home/antigravity/landrcy/engine-studio/public/assets/photo_studio_01_1k.hdr"
HDR_DST = "/home/antigravity/landrcy/heart-studio/public/assets/photo_studio_01_1k.hdr"

os.makedirs(OUT_DIR, exist_ok=True)
if os.path.exists(HDR_SRC) and not os.path.exists(HDR_DST):
    shutil.copy2(HDR_SRC, HDR_DST)


def make_seamless(img: Image.Image, size: int = 512) -> Image.Image:
    im = img.convert("RGB").resize((size, size), Image.Resampling.LANCZOS)
    half = size // 2
    shifted = ImageChops.offset(im, half, half)
    mask = Image.new("L", (size, size), 0)
    px = mask.load()
    for y in range(size):
        vy = 1.0 - abs((y / (size - 1)) * 2.0 - 1.0)
        wy = min(1.0, vy * 2.7)
        for x in range(size):
            vx = 1.0 - abs((x / (size - 1)) * 2.0 - 1.0)
            wx = min(1.0, vx * 2.7)
            px[x, y] = int(255 * (wx * wy))
    mask = mask.filter(ImageFilter.GaussianBlur(radius=size // 24))
    return Image.composite(im, shifted, mask)


def height_img_to_normal(h_img: Image.Image, strength: float = 2.5) -> Image.Image:
    w, h = h_img.size
    smooth = h_img.filter(ImageFilter.GaussianBlur(0.55))
    pix = list(smooth.getdata())
    lo = min(pix)
    hi = max(pix)
    span = max(1.0, float(hi - lo))
    norm_h = [(p - lo) / span for p in pix]

    out = bytearray(w * h * 3)
    idx = 0
    for y in range(h):
        ym = ((y - 1) % h) * w
        yc = y * w
        yp = ((y + 1) % h) * w
        for x in range(w):
            xm = (x - 1) % w
            xp = (x + 1) % w
            gx = (norm_h[yc + xp] - norm_h[yc + xm]) * 0.5 * strength
            gy = (norm_h[yp + x] - norm_h[ym + x]) * 0.5 * strength
            nx = -gx
            ny = -gy
            nz = 1.0
            inv = 1.0 / math.sqrt(nx * nx + ny * ny + nz * nz)
            out[idx] = max(0, min(255, int((nx * inv * 0.5 + 0.5) * 255)))
            out[idx + 1] = max(0, min(255, int((ny * inv * 0.5 + 0.5) * 255)))
            out[idx + 2] = max(0, min(255, int((nz * inv * 0.5 + 0.5) * 255)))
            idx += 3
    return Image.frombytes("RGB", (w, h), bytes(out))


def make_rough_from_height(h_img: Image.Image, r_min: float, r_max: float) -> Image.Image:
    pix = list(h_img.getdata())
    lo = min(pix)
    hi = max(pix)
    span = max(1.0, float(hi - lo))
    out = bytes(
        max(0, min(255, int((r_min + (1.0 - (p - lo) / span) * (r_max - r_min)) * 255)))
        for p in pix
    )
    return Image.frombytes("L", h_img.size, out)


def save_pack(name: str, diff: Image.Image, h_img: Image.Image, r_min: float, r_max: float, strength: float):
    diff.save(os.path.join(OUT_DIR, f"{name}_diff.jpg"), quality=93)
    height_img_to_normal(h_img, strength).save(os.path.join(OUT_DIR, f"{name}_nor.jpg"), quality=92)
    make_rough_from_height(h_img, r_min, r_max).save(os.path.join(OUT_DIR, f"{name}_rough.jpg"), quality=90)
    print(f"Generated real-tissue PBR pack: {name}")


def recolor_tissue(img: Image.Image, mul_rgb: tuple[float, float, float], bias_rgb: tuple[float, float, float] = (0, 0, 0)) -> Image.Image:
    pix = list(img.getdata())
    out = bytearray(len(pix) * 3)
    k = 0
    mr, mg, mb = mul_rgb
    br, bg, bb = bias_rgb
    for r, g, b in pix:
        out[k] = max(0, min(255, int(r * mr + br)))
        out[k + 1] = max(0, min(255, int(g * mg + bg)))
        out[k + 2] = max(0, min(255, int(b * mb + bb)))
        k += 3
    return Image.frombytes("RGB", img.size, bytes(out))


def build_myocardium_and_endocardium():
    # Authentic dusky brownish-rose / oxblood striated epicardial myocardium from real biological macro!
    src = Image.open(os.path.join(ART_DIR, "heart_epicardium_real_macro_1798096789208.jpg"))
    tile = make_seamless(src, 512)
    diff = ImageEnhance.Contrast(tile).enhance(1.14)
    diff = ImageEnhance.Sharpness(diff).enhance(1.18)

    lum = diff.convert("L")
    blur = lum.filter(ImageFilter.GaussianBlur(2.6))
    lp = list(lum.getdata())
    bp = list(blur.getdata())
    hp = bytes(max(0, min(255, int(l + (l - b) * 1.15))) for l, b in zip(lp, bp))
    h_img = Image.frombytes("L", (512, 512), hp)
    # Realistic wet organic tissue roughness (0.28..0.54 — subtle moist sheen, NOT glossy candy plastic!)
    save_pack("myocardium", diff, h_img, 0.28, 0.54, strength=2.6)

    # Deeper oxblood-rose trabeculated inner chamber endocardium lining
    endo_base = recolor_tissue(diff, (0.86, 0.68, 0.70))
    endo_base = ImageEnhance.Contrast(endo_base).enhance(1.24)
    ep = list(endo_base.getdata())
    w, h = 512, 512
    e_rgb = bytearray(w * h * 3)
    e_h = bytearray(w * h)
    k = 0
    for y in range(h):
        v = y / float(h) * math.tau
        sv = math.sin(v * 4.0) * 1.3
        for x in range(w):
            u = x / float(w) * math.tau
            ridge = 0.52 * math.sin(u * 6.0 + sv) + 0.34 * math.sin(v * 7.0 - math.cos(u * 4.0) * 1.2)
            rf = max(0.0, min(1.0, (ridge + 0.86) / 1.72))
            r, g, b = ep[k]
            e_rgb[k * 3] = max(0, min(255, int(r * (0.78 + 0.38 * rf))))
            e_rgb[k * 3 + 1] = max(0, min(255, int(g * (0.72 + 0.34 * rf))))
            e_rgb[k * 3 + 2] = max(0, min(255, int(b * (0.74 + 0.34 * rf))))
            e_h[k] = max(0, min(255, int(0.55 * hp[k] + 0.45 * rf * 255.0)))
            k += 1
    save_pack("endocardium", Image.frombytes("RGB", (w, h), bytes(e_rgb)), Image.frombytes("L", (w, h), bytes(e_h)), 0.26, 0.50, strength=3.4)


def build_adipose():
    # Soft warm creamy-peach / pale ochre lobulated subepicardial adipose (NOT neon banana yellow!)
    src = Image.open(os.path.join(ART_DIR, "heart_adipose_macro_1798092137003.jpg"))
    tile = make_seamless(src, 512)
    # Desaturate slightly & shift toward lifelike warm creamy-apricot/ochre fat matching real reference specimen
    diff = ImageEnhance.Color(tile).enhance(0.76)
    diff = recolor_tissue(diff, (1.02, 0.90, 0.78), (8, 2, 6))
    diff = ImageEnhance.Contrast(diff).enhance(1.12)
    h_img = diff.convert("L")
    save_pack("adipose", diff, h_img, 0.30, 0.56, strength=2.9)


def build_vessels_and_membranes():
    # REAL organic elastic tunica adventitia macro photo — ZERO synthetic grid/weave!
    src = Image.open(os.path.join(ART_DIR, "heart_vessel_tissue_macro_1798096787632.jpg"))
    tile = make_seamless(src, 512)
    h_vessel = tile.convert("L")

    # 1. Elastic Aorta & Arch: smooth moist fleshy coral-terracotta (matching heart_reference_1798092076200.jpg!)
    aorta_diff = recolor_tissue(tile, (0.94, 0.62, 0.58), (8, -6, -6))
    aorta_diff = ImageEnhance.Contrast(aorta_diff).enhance(1.12)
    save_pack("artery_vessel", aorta_diff, h_vessel, 0.28, 0.48, strength=1.5)

    # 2. Pulmonary Trunk & Vena Cavae: authentic muted dusty plum-slate / fleshy mauve-grey (ZERO bright purple!)
    vein_gray = ImageEnhance.Color(tile).enhance(0.32)
    vein_diff = recolor_tissue(vein_gray, (0.72, 0.60, 0.69), (6, 2, 12))
    vein_diff = ImageEnhance.Contrast(vein_diff).enhance(1.14)
    save_pack("vein_vessel", vein_diff, h_vessel, 0.30, 0.50, strength=1.4)

    # 3. Pearlescent ivory-rose fibrous collagen cardiac valves
    val_base = ImageEnhance.Color(tile).enhance(0.28)
    val_diff = recolor_tissue(val_base, (1.06, 1.00, 0.96), (18, 14, 12))
    save_pack("valve_collagen", val_diff, h_vessel, 0.24, 0.44, strength=1.6)

    # 4. Translucent pale rose-ivory fibrous pericardial membrane
    peri_diff = recolor_tissue(val_base, (1.02, 0.92, 0.90), (14, 8, 8))
    save_pack("pericardium", peri_diff, h_vessel, 0.32, 0.54, strength=1.4)


if __name__ == "__main__":
    build_myocardium_and_endocardium()
    build_adipose()
    build_vessels_and_membranes()
    print("All lifelike real-photo Heart Studio PBR textures generated cleanly!")
