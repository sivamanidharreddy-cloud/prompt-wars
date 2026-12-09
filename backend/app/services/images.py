import base64
import colorsys
import json
import math
import uuid
from pathlib import Path
from typing import Dict, List, Optional, Tuple

import httpx
from fastapi import HTTPException, UploadFile, status
from PIL import Image, ImageFilter, UnidentifiedImageError

from ..config import (
    ALLOWED_IMAGE_EXTENSIONS,
    GEMINI_API_KEY,
    GEMINI_MODEL,
    MAX_UPLOAD_BYTES,
    OPENAI_API_KEY,
    OPENAI_MODEL,
    UPLOADS_DIR,
)


def _classify_rgb_color(r: int, g: int, b: int) -> Tuple[str, str]:
    """Map an RGB triplet to a descriptive color name and representative hex swatch."""
    rn, gn, bn = r / 255.0, g / 255.0, b / 255.0
    h, s, v = colorsys.rgb_to_hsv(rn, gn, bn)
    hue_deg = h * 360.0

    if v < 0.17:
        return "Midnight Black", "#0f172a"
    if s < 0.16:
        if v < 0.35:
            return "Obsidian Charcoal", "#334155"
        if v < 0.62:
            return "Gunmetal / Slate", "#64748b"
        if v < 0.84:
            return "Brushed Silver / Metallic", "#cbd5e1"
        return "Off-White / Pearl", "#f1f5f9"

    if 15 <= hue_deg < 42:
        if v < 0.55:
            return "Warm Brown / Leather", "#7c4a2d"
        return "Orange / Amber Accent", "#f97316"
    if 42 <= hue_deg < 68:
        return "Gold / Yellow", "#eab308"
    if 68 <= hue_deg < 160:
        return "Forest / Emerald Green", "#10b981"
    if 160 <= hue_deg < 200:
        return "Cyan / Teal", "#06b6d4"
    if 200 <= hue_deg < 245:
        if v < 0.45:
            return "Deep Navy Blue", "#1e3a8a"
        return "Cobalt / Electric Blue", "#3b82f6"
    if 245 <= hue_deg < 295:
        return "Purple / Indigo", "#8b5cf6"
    if 295 <= hue_deg < 340:
        return "Magenta / Rose", "#ec4899"
    return "Crimson Red", "#ef4444"


def _analyze_colors_and_geometry(rgb: Image.Image) -> Dict:
    """Extract foreground color palette, edge complexity, symmetry, and silhouette shape."""
    work = rgb.resize((96, 96), Image.Resampling.BILINEAR)
    w, h = work.size
    pixels = list(work.getdata())

    # Center-weighted foreground sampling (middle 64x64) + accent scan across full image
    color_weights: Dict[str, float] = {}
    color_hex: Dict[str, str] = {}
    total_weight = 0.0
    luminous_cyan_blue = 0

    for y in range(h):
        for x in range(w):
            r, g, b = pixels[y * w + x]
            in_center = (16 <= x < 80) and (16 <= y < 80)
            weight = 2.5 if in_center else 0.6
            name, hx = _classify_rgb_color(r, g, b)
            color_weights[name] = color_weights.get(name, 0.0) + weight
            color_hex[name] = hx
            total_weight += weight

            _, s, v = colorsys.rgb_to_hsv(r / 255.0, g / 255.0, b / 255.0)
            if in_center and v > 0.65 and s > 0.35 and name in ("Cyan / Teal", "Cobalt / Electric Blue", "Purple / Indigo"):
                luminous_cyan_blue += 1

    sorted_colors = sorted(color_weights.items(), key=lambda kv: kv[1], reverse=True)
    palette = [
        {
            "name": name,
            "hex": color_hex[name],
            "share_pct": round((wt / max(total_weight, 1.0)) * 100.0, 1),
        }
        for name, wt in sorted_colors[:4]
    ]

    # Pick most informative non-background accent if dominant is very dark/neutral
    primary_color = palette[0]["name"] if palette else "Unknown"
    secondary_color = palette[1]["name"] if len(palette) > 1 else None
    accent_colors = [c["name"] for c in palette if c["name"] not in ("Midnight Black", "Obsidian Charcoal") and c["share_pct"] >= 3.0]

    # Edge & silhouette geometry
    gray = work.convert("L")
    edges = gray.filter(ImageFilter.FIND_EDGES)
    edge_px = list(edges.getdata())
    strong_coords = [(idx % w, idx // w) for idx, val in enumerate(edge_px) if val > 38]
    edge_density = round((len(strong_coords) / (w * h)) * 100.0, 1)

    if len(strong_coords) >= 12:
        xs = [p[0] for p in strong_coords]
        ys = [p[1] for p in strong_coords]
        fg_w = max(xs) - min(xs) + 1
        fg_h = max(ys) - min(ys) + 1
        fg_aspect = round(fg_w / max(fg_h, 1), 2)
    else:
        fg_aspect = round(rgb.width / max(rgb.height, 1), 2)

    # Horizontal symmetry of center 64x64 grayscale
    gray_px = list(gray.getdata())
    sym_diff = 0.0
    sym_count = 0
    for y in range(16, 80):
        for x in range(16, 48):
            left_v = gray_px[y * w + x]
            right_v = gray_px[y * w + (95 - x)]
            sym_diff += abs(left_v - right_v)
            sym_count += 1
    symmetry_pct = round(max(0.0, 100.0 - (sym_diff / max(sym_count, 1)) / 2.55), 1)
    luminous_pct = round((luminous_cyan_blue / (64 * 64)) * 100.0, 1)

    # Infer shape description & probable visual category
    color_names_set = {c["name"] for c in palette}
    if luminous_pct >= 3.5 and fg_aspect <= 1.25:
        shape = "Rectangular handheld slab with active screen region"
        category = "Electronics"
        char_list = [
            f"Luminous display highlight ({luminous_pct}% central area)",
            "Sleek low-bezel rectangular geometry",
            f"High horizontal symmetry ({symmetry_pct}%)",
        ]
    elif ("Brushed Silver / Metallic" in color_names_set or "Warm Brown / Leather" in color_names_set) and symmetry_pct >= 72 and edge_density >= 12:
        shape = "Circular / radial dial profile with symmetric strap axis"
        category = "Accessories & Watches"
        char_list = [
            "Radial metallic bezel / dial contrast",
            "Warm leather or articulated strap silhouette",
            f"Structured dial edge density ({edge_density}%)",
        ]
    elif ("Deep Navy Blue" in color_names_set or "Cobalt / Electric Blue" in color_names_set) and ("Orange / Amber Accent" in color_names_set or fg_aspect <= 1.15):
        shape = "Structured vertical pack with rounded top contour"
        category = "Bags & Luggage"
        char_list = [
            "Soft-structured fabric/nylon body",
            "High-contrast accent tag or zipper line",
            f"Vertical daypack proportions (aspect {fg_aspect})",
        ]
    else:
        if 0.85 <= fg_aspect <= 1.2:
            shape = "Compact square / rounded-corner profile"
        elif fg_aspect > 1.2:
            shape = "Wide horizontal profile"
        else:
            shape = "Tall vertical profile"
        category = "Electronics" if luminous_pct > 1.5 else "Other"
        char_list = [
            f"Dominant {primary_color} surface finish",
            f"Edge detail density: {edge_density}%",
            f"Profile symmetry: {symmetry_pct}%",
        ]

    if accent_colors:
        char_list.append(f"Secondary/accent tone: {', '.join(accent_colors[:2])}")

    return {
        "object_category": category,
        "primary_color": primary_color,
        "secondary_color": secondary_color,
        "colors": palette,
        "shape": shape,
        "visual_characteristics": char_list,
        "brand_or_model": "Not visually confirmed (requires visible logo or Live Vision AI)",
        "fg_aspect_ratio": fg_aspect,
        "edge_density_pct": edge_density,
        "symmetry_pct": symmetry_pct,
        "analysis_source": "deterministic_cv_fallback",
    }


async def _try_live_image_understanding(image_path: Path) -> Optional[Dict]:
    """Use Gemini or OpenAI Vision API to extract structured object understanding when configured."""
    if not GEMINI_API_KEY and not OPENAI_API_KEY:
        return None

    ext = image_path.suffix.lower().lstrip(".")
    mime = "image/jpeg" if ext in ("jpg", "jpeg") else f"image/{ext}"
    b64 = base64.b64encode(image_path.read_bytes()).decode()

    prompt = (
        "Analyze this Lost & Found item photo and return strict JSON with keys:\n"
        '{"object_category": "<Electronics|Bags & Luggage|Accessories & Watches|Wallets & IDs|Keys|Books & Documents|Clothing|Other>", '
        '"primary_color": "<color name>", "secondary_color": "<color name or null>", '
        '"shape": "<concise physical shape description>", '
        '"visual_characteristics": ["<3-4 observable physical features>"], '
        '"brand_or_model": "<brand/model ONLY if visually supported by logos/hardware; otherwise \'Not visually identifiable\'>"}.'
    )

    if GEMINI_API_KEY:
        try:
            url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent?key={GEMINI_API_KEY}"
            body = {
                "contents": [{"parts": [{"text": prompt}, {"inline_data": {"mime_type": mime, "data": b64}}]}],
                "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
            }
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, json=body)
                if resp.status_code == 200:
                    parsed = json.loads(resp.json()["candidates"][0]["content"]["parts"][0]["text"])
                    parsed["analysis_source"] = "gemini_vision"
                    return parsed
        except Exception:
            return None

    if OPENAI_API_KEY:
        try:
            url = "https://api.openai.com/v1/chat/completions"
            headers = {"Authorization": f"Bearer {OPENAI_API_KEY}"}
            body = {
                "model": OPENAI_MODEL,
                "temperature": 0.1,
                "response_format": {"type": "json_object"},
                "messages": [
                    {
                        "role": "user",
                        "content": [
                            {"type": "text", "text": prompt},
                            {"type": "image_url", "image_url": {"url": f"data:{mime};base64,{b64}"}},
                        ],
                    }
                ],
            }
            async with httpx.AsyncClient(timeout=15.0) as client:
                resp = await client.post(url, headers=headers, json=body)
                if resp.status_code == 200:
                    parsed = json.loads(resp.json()["choices"][0]["message"]["content"])
                    parsed["analysis_source"] = "openai_vision"
                    return parsed
        except Exception:
            return None

    return None


def compute_image_signature(image_path: Path, visual_override: Optional[Dict] = None) -> Dict:
    """Compute perceptual dHash, 4x4x4 RGB histogram, aspect ratio, and structured visual understanding."""
    with Image.open(image_path) as img:
        rgb = img.convert("RGB")
        width, height = rgb.size
        aspect_ratio = round(width / max(height, 1), 3)

        # 64-bit difference hash (9x8 grayscale)
        gray = rgb.resize((9, 8), Image.Resampling.LANCZOS).convert("L")
        pixels = list(gray.getdata())
        bits = []
        for row in range(8):
            for col in range(8):
                left = pixels[row * 9 + col]
                right = pixels[row * 9 + col + 1]
                bits.append("1" if left > right else "0")
        dhash = "".join(bits)

        # 4x4x4 RGB histogram (64 bins)
        small = rgb.resize((64, 64), Image.Resampling.BILINEAR)
        bins = [0] * 64
        r_sum = g_sum = b_sum = 0
        total_px = 64 * 64
        for r, g, b in small.getdata():
            r_sum += r
            g_sum += g
            b_sum += b
            idx = ((r >> 6) << 4) | ((g >> 6) << 2) | (b >> 6)
            bins[idx] += 1
        norm = math.sqrt(sum(v * v for v in bins)) or 1.0
        histogram = [round(v / norm, 5) for v in bins]

        avg_rgb = [round(r_sum / total_px), round(g_sum / total_px), round(b_sum / total_px)]
        cv_understanding = _analyze_colors_and_geometry(rgb)

    if visual_override:
        # Merge live Vision AI fields while preserving color swatches from CV
        merged = {**cv_understanding, **visual_override}
    else:
        merged = cv_understanding

    return {
        "dhash": dhash,
        "histogram": histogram,
        "avg_rgb": avg_rgb,
        "aspect_ratio": aspect_ratio,
        "visual_analysis": merged,
    }


async def analyze_image_understanding(image_path: Path) -> Dict:
    """Run full image understanding (Live Vision AI when configured, else deterministic CV analysis)."""
    live = await _try_live_image_understanding(image_path)
    sig = compute_image_signature(image_path, visual_override=live)
    return sig


def compare_image_signatures(sig_a: Dict, sig_b: Dict) -> Tuple[float, str]:
    """Deterministically compare two computed image signatures + visual understanding. Returns (score_0_100, summary)."""
    if not sig_a or not sig_b or "dhash" not in sig_a or "dhash" not in sig_b:
        return 35.0, "One or both reports lack an image; baseline visual prior applied."

    hash_a: str = sig_a["dhash"]
    hash_b: str = sig_b["dhash"]
    hamming = sum(c1 != c2 for c1, c2 in zip(hash_a, hash_b))
    dhash_sim = max(0.0, 1.0 - (hamming / 64.0))

    hist_a: List[float] = sig_a.get("histogram", [])
    hist_b: List[float] = sig_b.get("histogram", [])
    hist_sim = 0.0
    if hist_a and hist_b and len(hist_a) == len(hist_b):
        hist_sim = sum(a * b for a, b in zip(hist_a, hist_b))
        hist_sim = max(0.0, min(1.0, hist_sim))

    ar_a = float(sig_a.get("aspect_ratio", 1.0))
    ar_b = float(sig_b.get("aspect_ratio", 1.0))
    ar_sim = max(0.0, 1.0 - abs(ar_a - ar_b) / max(ar_a, ar_b, 1.0))

    va = sig_a.get("visual_analysis", {})
    vb = sig_b.get("visual_analysis", {})
    colors_a = {c.get("name") for c in va.get("colors", []) if isinstance(c, dict)}
    colors_b = {c.get("name") for c in vb.get("colors", []) if isinstance(c, dict)}
    color_overlap = (len(colors_a & colors_b) / max(len(colors_a | colors_b), 1)) if (colors_a and colors_b) else 0.5
    cat_bonus = 0.08 if (va.get("object_category") and va.get("object_category") == vb.get("object_category")) else 0.0

    combined = (0.38 * hist_sim) + (0.32 * dhash_sim) + (0.12 * ar_sim) + (0.18 * color_overlap) + cat_bonus
    score = round(max(0.0, min(100.0, combined * 100.0)), 1)

    shared_colors = sorted(colors_a & colors_b)
    color_phrase = (
        f"shared colors [{', '.join(shared_colors[:2])}]"
        if shared_colors
        else f"palette comparison ({va.get('primary_color', 'N/A')} vs {vb.get('primary_color', 'N/A')})"
    )
    summary = (
        f"Visual analysis: {round(hist_sim * 100)}% RGB histogram match, "
        f"{round(dhash_sim * 100)}% structural dHash similarity, {color_phrase}."
    )
    return score, summary


def _validate_and_save_bytes(filename: str, raw_bytes: bytes, dest: Path) -> None:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_IMAGE_EXTENSIONS:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported image format '{ext}'. Allowed: PNG, JPG, JPEG, WEBP.",
        )
    if len(raw_bytes) == 0:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Uploaded image file is empty.")
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Image exceeds the 5 MB upload limit.",
        )

    dest.write_bytes(raw_bytes)
    try:
        with Image.open(dest) as img:
            img.verify()
        with Image.open(dest) as clean_img:
            if clean_img.mode not in ("RGB", "RGBA"):
                clean_img = clean_img.convert("RGB")
            clean_img.save(dest)
    except (UnidentifiedImageError, OSError):
        dest.unlink(missing_ok=True)
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or corrupted image file.")


async def analyze_uploaded_preview(upload: UploadFile) -> Dict:
    """Validate an uploaded image temporarily, run visual understanding, and clean up temp file."""
    if not upload or not upload.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Image filename is missing.")
    ext = Path(upload.filename).suffix.lower()
    raw_bytes = await upload.read()
    tmp_path = UPLOADS_DIR / f"tmp_preview_{uuid.uuid4().hex}{ext}"
    try:
        _validate_and_save_bytes(upload.filename, raw_bytes, tmp_path)
        sig = await analyze_image_understanding(tmp_path)
        return sig.get("visual_analysis", {})
    finally:
        tmp_path.unlink(missing_ok=True)


async def save_validated_image(upload: UploadFile) -> Tuple[str, str]:
    """Validate an uploaded image safely, store under uploads/, analyze visual understanding, and return (url, json)."""
    if not upload or not upload.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Image filename is missing.")

    ext = Path(upload.filename).suffix.lower()
    raw_bytes = await upload.read()
    safe_name = f"{uuid.uuid4().hex}{ext}"
    dest = UPLOADS_DIR / safe_name

    _validate_and_save_bytes(upload.filename, raw_bytes, dest)
    signature = await analyze_image_understanding(dest)
    return f"/uploads/{safe_name}", json.dumps(signature)
