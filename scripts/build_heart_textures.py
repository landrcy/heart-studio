#!/usr/bin/env python3
"""Generate museum-grade seamless PBR textures (diffuse, normal, roughness) for Human Heart Studio
using pure Python + Pillow (no numpy), derived from photographic myocardium and adipose macro references."""
import math
import os
import random
import shutil
from PIL import Image, ImageFilter, ImageEnhance

ART_DIR = "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/0660c3f6-ec87-40e8-84ff-77c829070fad"
OUT_DIR = "/home/antigravity/landrcy/heart-studio/public/assets/textures"
HDR_SRC = "/home/antigravity/landrcy/engine-studio/public/assets/photo_studio_01_1k.hdr"
HDR_DST = "/home/antigravity/landrcy/heart-studio/public/assets/photo_studio_01_1k.hdr"

os.makedirs(OUT_DIR, exist_ok=True)
if os.path.exists(HDR_SRC) and not os.path.exists(HDR_DST):
    shutil.copy2(HDR_SRC, HDR_DST)


def height_img_to_normal(h_img: Image.Image, strength: float = 3.0) -> Image.Image:
    w, h = h_img.size
    pix = list(h_img.getdata())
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
    diff.save(os.path.join(OUT_DIR, f"{name}_diff.jpg"), quality=92)
    height_img_to_normal(h_img, strength).save(os.path.join(OUT_DIR, f"{name}_nor.jpg"), quality=92)
    make_rough_from_height(h_img, r_min, r_max).save(os.path.join(OUT_DIR, f"{name}_rough.jpg"), quality=90)
    print(f"Generated PBR pack: {name}")


def build_myocardium_and_endocardium():
    src = Image.open(os.path.join(ART_DIR, "heart_myocardium_macro_1798092078224.jpg")).convert("RGB")
    src = src.resize((512, 512), Image.LANCZOS)
    diff = ImageEnhance.Color(src).enhance(1.18)
    diff = ImageEnhance.Contrast(diff).enhance(1.22)

    lum = diff.convert("L")
    blur = lum.filter(ImageFilter.GaussianBlur(3.0))
    lp = list(lum.getdata())
    bp = list(blur.getdata())
    hp = bytes(max(0, min(255, int(l + (l - b) * 1.35))) for l, b in zip(lp, bp))
    h_img = Image.frombytes("L", (512, 512), hp)
    save_pack("myocardium", diff, h_img, 0.20, 0.44, strength=3.6)

    # Trabeculated dark oxblood crimson endocardium lining inner ventricular walls
    endo_src = ImageEnhance.Brightness(diff).enhance(0.78)
    endo_src = ImageEnhance.Contrast(endo_src).enhance(1.32)
    ep = list(endo_src.getdata())
    w, h = 512, 512
    e_rgb = bytearray(w * h * 3)
    e_h = bytearray(w * h)
    k = 0
    for y in range(h):
        v = y / float(h) * 2.0 * math.pi
        sv5 = math.sin(v * 5.0) * 1.7
        for x in range(w):
            u = x / float(w) * 2.0 * math.pi
            ridge = (
                0.50 * math.sin(u * 9.0 + sv5)
                + 0.35 * math.sin(v * 11.0 - math.cos(u * 6.0) * 1.5)
                + 0.22 * math.cos((u + v) * 14.0)
            )
            rf = max(0.0, min(1.0, (ridge + 1.07) / 2.14))
            r, g, b = ep[k]
            e_rgb[k * 3] = max(0, min(255, int(r * (0.76 + 0.46 * rf))))
            e_rgb[k * 3 + 1] = max(0, min(255, int(g * (0.58 + 0.40 * rf))))
            e_rgb[k * 3 + 2] = max(0, min(255, int(b * (0.62 + 0.42 * rf))))
            e_h[k] = max(0, min(255, int(0.42 * hp[k] + 0.58 * rf * 255.0)))
            k += 1
    endo_diff = Image.frombytes("RGB", (w, h), bytes(e_rgb))
    endo_h = Image.frombytes("L", (w, h), bytes(e_h))
    save_pack("endocardium", endo_diff, endo_h, 0.18, 0.42, strength=4.6)


def build_adipose():
    src = Image.open(os.path.join(ART_DIR, "heart_adipose_macro_1798092137003.jpg")).convert("RGB")
    src = src.resize((512, 512), Image.LANCZOS)
    diff = ImageEnhance.Contrast(src).enhance(1.12)
    diff = ImageEnhance.Color(diff).enhance(1.08)
    h_img = diff.convert("L")
    save_pack("adipose", diff, h_img, 0.22, 0.48, strength=3.8)


def build_organic_tissue_pack(name: str, base_rgb: tuple[int, int, int], amp_rgb: tuple[int, int, int],
                              freq_u: float, freq_v: float, r_min: float, r_max: float, strength: float, seed: int):
    w, h = 512, 512
    rng = random.Random(seed)
    n_bytes = bytes(rng.randint(0, 255) for _ in range(w * h))
    n_img = Image.frombytes("L", (w, h), n_bytes).filter(ImageFilter.GaussianBlur(2.4))
    npix = list(n_img.getdata())

    rgb = bytearray(w * h * 3)
    h_bytes = bytearray(w * h)
    k = 0
    for y in range(h):
        v = y / float(h) * 2.0 * math.pi
        for x in range(w):
            u = x / float(w) * 2.0 * math.pi
            wave = (
                0.50
                + 0.28 * math.sin(v * freq_v + 0.55 * math.sin(u * 5.0))
                + 0.22 * math.cos(u * freq_u + v * 6.0)
            )
            nf = npix[k] / 255.0
            hf = max(0.0, min(1.0, 0.62 * wave + 0.38 * nf))
            d = hf - 0.5
            rgb[k * 3] = max(0, min(255, int(base_rgb[0] + d * amp_rgb[0])))
            rgb[k * 3 + 1] = max(0, min(255, int(base_rgb[1] + d * amp_rgb[1])))
            rgb[k * 3 + 2] = max(0, min(255, int(base_rgb[2] + d * amp_rgb[2])))
            h_bytes[k] = max(0, min(255, int(hf * 255.0)))
            k += 1
    diff = Image.frombytes("RGB", (w, h), bytes(rgb))
    h_img = Image.frombytes("L", (w, h), bytes(h_bytes))
    save_pack(name, diff, h_img, r_min, r_max, strength)


if __name__ == "__main__":
    build_myocardium_and_endocardium()
    build_adipose()
    # Elastic arterial wall (Aorta & Coronary Arteries)
    build_organic_tissue_pack("artery_vessel", (192, 86, 80), (54, 38, 34), 10.0, 22.0, 0.20, 0.42, 2.8, 101)
    # Venous & Pulmonary Trunk wall (Vena Cavae, Pulmonary Trunk, Cardiac Veins)
    build_organic_tissue_pack("vein_vessel", (118, 94, 138), (48, 40, 52), 12.0, 20.0, 0.22, 0.44, 2.6, 202)
    # Pearlescent Collagen Valve Leaflets & Fibrous Skeleton
    build_organic_tissue_pack("valve_collagen", (236, 218, 208), (30, 32, 32), 18.0, 28.0, 0.18, 0.42, 2.4, 303)
    # Translucent Fibrous Pericardial Sac Membrane
    build_organic_tissue_pack("pericardium", (230, 206, 202), (34, 36, 36), 22.0, 18.0, 0.26, 0.50, 2.4, 404)
    print("All Heart Studio PBR textures generated cleanly!")
