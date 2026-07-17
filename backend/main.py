"""PreTTy API — parse PPTX/PDF into editable slides + design tokens."""

from __future__ import annotations

import colorsys
import io
import re
import zipfile
from collections import Counter
from typing import Any

from fastapi import FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pptx import Presentation
from pptx.enum.shapes import MSO_SHAPE_TYPE
from pptx.util import Inches, Pt
import fitz  # PyMuPDF

app = FastAPI(title="PreTTy API", version="1.0.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Canonical slide canvas (16:9)
SLIDE_W = 1920
SLIDE_H = 1080


def _rgb_hex(r: int, g: int, b: int) -> str:
    return f"#{r:02X}{g:02X}{b:02X}"


def _normalize_hex(color: str | None) -> str | None:
    if not color:
        return None
    c = color.strip().upper()
    if re.fullmatch(r"#[0-9A-F]{6}", c):
        return c
    if re.fullmatch(r"[0-9A-F]{6}", c):
        return f"#{c}"
    return None


def _color_distance(a: tuple[int, int, int], b: tuple[int, int, int]) -> float:
    return ((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2) ** 0.5


def _palette_from_counts(counts: Counter[str], limit: int = 8) -> list[dict[str, Any]]:
    """Cluster near-duplicate colors and return ranked palette."""
    parsed: list[tuple[str, int, tuple[int, int, int]]] = []
    for hex_c, n in counts.most_common(80):
        hx = _normalize_hex(hex_c)
        if not hx:
            continue
        rgb = (int(hx[1:3], 16), int(hx[3:5], 16), int(hx[5:7], 16))
        # Skip near-pure extremes that dominate screenshots
        if sum(rgb) < 25 or sum(rgb) > 740:
            continue
        parsed.append((hx, n, rgb))

    clusters: list[dict[str, Any]] = []
    for hx, n, rgb in parsed:
        placed = False
        for cl in clusters:
            if _color_distance(rgb, cl["rgb"]) < 42:
                cl["count"] += n
                if n > cl["weight"]:
                    cl["hex"] = hx
                    cl["rgb"] = rgb
                    cl["weight"] = n
                placed = True
                break
        if not placed:
            clusters.append({"hex": hx, "rgb": rgb, "count": n, "weight": n})

    clusters.sort(key=lambda c: c["count"], reverse=True)
    out = []
    for cl in clusters[:limit]:
        r, g, b = [x / 255 for x in cl["rgb"]]
        h, s, v = colorsys.rgb_to_hsv(r, g, b)
        role = "accent"
        if s < 0.12:
            role = "neutral"
        elif v < 0.35:
            role = "ink"
        elif h < 0.08 or h > 0.92:
            role = "warm"
        elif 0.25 < h < 0.55:
            role = "nature"
        out.append(
            {
                "hex": cl["hex"],
                "role": role,
                "share": round(cl["count"] / max(1, sum(c["count"] for c in clusters)), 3),
            }
        )
    return out


def _font_kit(fonts: Counter[str], display_votes: Counter[str] | None = None) -> dict[str, Any]:
    ranked = [f for f, _ in fonts.most_common(12) if f and f.lower() not in {"", "unknown"}]
    # Prefer fonts that appear at larger sizes as the display face
    display = ranked[0] if ranked else "Georgia"
    if display_votes:
        top_display = [f for f, _ in display_votes.most_common(6) if f in ranked]
        if top_display:
            display = top_display[0]
    body_candidates = [f for f in ranked if f != display]
    body = body_candidates[0] if body_candidates else display
    return {
        "display": display,
        "body": body,
        "all": ranked,
        "kitName": f"{display} × {body}" if display != body else display,
    }


def _emu_to_px(emu: int, slide_emu: int, canvas: int) -> float:
    if slide_emu <= 0:
        return 0.0
    return round(emu / slide_emu * canvas, 2)


def _shape_text_runs(shape) -> list[dict[str, Any]]:
    elements: list[dict[str, Any]] = []
    if not getattr(shape, "has_text_frame", False):
        return elements
    tf = shape.text_frame
    full = (tf.text or "").strip()
    if not full:
        return elements

    font_name = None
    font_size = None
    bold = False
    color = None
    align = "left"

    for para in tf.paragraphs:
        if para.alignment is not None:
            try:
                align = str(para.alignment).split(".")[-1].lower()
            except Exception:
                pass
        for run in para.runs:
            if run.font.name:
                font_name = run.font.name
            if run.font.size:
                font_size = round(run.font.size.pt, 1)
            if run.font.bold:
                bold = True
            try:
                if run.font.color and run.font.color.rgb:
                    color = f"#{str(run.font.color.rgb)}"
            except Exception:
                pass

    elements.append(
        {
            "type": "text",
            "text": full,
            "fontFamily": font_name or "Arial",
            "fontSize": font_size or 18,
            "bold": bool(bold),
            "color": color or "#1A1A1A",
            "align": align if align in {"left", "center", "right"} else "left",
        }
    )
    return elements


def parse_pptx(data: bytes) -> dict[str, Any]:
    prs = Presentation(io.BytesIO(data))
    sw = int(prs.slide_width)
    sh = int(prs.slide_height)
    slides_out: list[dict[str, Any]] = []
    fonts: Counter[str] = Counter()
    display_votes: Counter[str] = Counter()
    colors: Counter[str] = Counter()

    for idx, slide in enumerate(prs.slides):
        elements: list[dict[str, Any]] = []
        bg = "#FFFFFF"
        try:
            fill = slide.background.fill
            if fill.type is not None:
                try:
                    bg = f"#{str(fill.fore_color.rgb)}"
                    colors[bg] += 40
                except Exception:
                    pass
        except Exception:
            pass

        for shape in slide.shapes:
            left = _emu_to_px(int(shape.left), sw, SLIDE_W)
            top = _emu_to_px(int(shape.top), sh, SLIDE_H)
            width = _emu_to_px(int(shape.width), sw, SLIDE_W)
            height = _emu_to_px(int(shape.height), sh, SLIDE_H)

            if shape.shape_type == MSO_SHAPE_TYPE.PICTURE:
                elements.append(
                    {
                        "id": f"s{idx}-img-{shape.shape_id}",
                        "type": "image",
                        "x": left,
                        "y": top,
                        "w": width,
                        "h": height,
                        "label": "Embedded image",
                    }
                )
                continue

            # Solid shape fill as color block
            try:
                if shape.fill and shape.fill.type is not None:
                    try:
                        fill_hex = f"#{str(shape.fill.fore_color.rgb)}"
                        colors[fill_hex] += 8
                        if not getattr(shape, "has_text_frame", False) or not (shape.text_frame.text or "").strip():
                            elements.append(
                                {
                                    "id": f"s{idx}-rect-{shape.shape_id}",
                                    "type": "rect",
                                    "x": left,
                                    "y": top,
                                    "w": width,
                                    "h": height,
                                    "fill": fill_hex,
                                }
                            )
                            continue
                    except Exception:
                        pass
            except Exception:
                pass

            for ti, te in enumerate(_shape_text_runs(shape)):
                fonts[te["fontFamily"]] += 1
                size = float(te.get("fontSize") or 18)
                display_votes[te["fontFamily"]] += max(1, int(size))
                colors[te["color"]] += 3
                elements.append(
                    {
                        "id": f"s{idx}-t-{shape.shape_id}-{ti}",
                        "type": "text",
                        "x": left,
                        "y": top,
                        "w": max(width, 40),
                        "h": max(height, 24),
                        **te,
                    }
                )

        title = ""
        for el in elements:
            if el.get("type") == "text" and el.get("text"):
                title = el["text"].split("\n")[0][:80]
                break
        if not title:
            title = f"Slide {idx + 1}"

        slides_out.append(
            {
                "id": f"slide-{idx + 1}",
                "title": title,
                "background": bg,
                "elements": elements,
            }
        )

    return {
        "sourceType": "pptx",
        "width": SLIDE_W,
        "height": SLIDE_H,
        "slides": slides_out,
        "designKit": {
            "fonts": _font_kit(fonts, display_votes),
            "palette": _palette_from_counts(colors),
        },
    }


def parse_pdf(data: bytes) -> dict[str, Any]:
    doc = fitz.open(stream=data, filetype="pdf")
    slides_out: list[dict[str, Any]] = []
    fonts: Counter[str] = Counter()
    display_votes: Counter[str] = Counter()
    colors: Counter[str] = Counter()

    for idx, page in enumerate(doc):
        rect = page.rect
        sx = SLIDE_W / rect.width if rect.width else 1
        sy = SLIDE_H / rect.height if rect.height else 1

        # Background via low-res pixmap sampling
        bg = "#FFFFFF"
        try:
            pix = page.get_pixmap(matrix=fitz.Matrix(0.15, 0.15), alpha=False)
            samples = pix.samples
            # Average corner-ish pixels for bg estimate
            w, h = pix.width, pix.height
            pts = [(2, 2), (w - 3, 2), (2, h - 3), (w // 2, h // 2)]
            rs, gs, bs = [], [], []
            for x, y in pts:
                if 0 <= x < w and 0 <= y < h:
                    i = (y * w + x) * 3
                    rs.append(samples[i])
                    gs.append(samples[i + 1])
                    bs.append(samples[i + 2])
            if rs:
                bg = _rgb_hex(int(sum(rs) / len(rs)), int(sum(gs) / len(gs)), int(sum(bs) / len(bs)))
                colors[bg] += 30

            # Sample more pixels for palette
            step = max(1, (w * h) // 800)
            for i in range(0, w * h, step):
                o = i * 3
                if o + 2 >= len(samples):
                    break
                colors[_rgb_hex(samples[o], samples[o + 1], samples[o + 2])] += 1
        except Exception:
            pass

        elements: list[dict[str, Any]] = []
        blocks = page.get_text("dict", flags=fitz.TEXT_PRESERVE_WHITESPACE)["blocks"]
        ei = 0
        for block in blocks:
            if block.get("type") != 0:
                continue
            for line in block.get("lines", []):
                spans = line.get("spans", [])
                if not spans:
                    continue
                text = "".join(s.get("text", "") for s in spans).strip()
                if not text:
                    continue
                span0 = spans[0]
                bbox = line.get("bbox") or span0.get("bbox")
                x0, y0, x1, y1 = bbox
                font = span0.get("font", "Arial")
                # Clean subset prefix like ABCDEF+FontName
                font = font.split("+")[-1]
                size = round(float(span0.get("size", 16)) * ((sx + sy) / 2), 1)
                c = span0.get("color", 0)
                if isinstance(c, int):
                    color = _rgb_hex((c >> 16) & 255, (c >> 8) & 255, c & 255)
                else:
                    color = "#1A1A1A"
                fonts[font] += 1
                display_votes[font] += max(1, int(size))
                colors[color] += 2
                flags = span0.get("flags", 0)
                bold = bool(flags & 2 ** 4) or "Bold" in font
                elements.append(
                    {
                        "id": f"p{idx}-t-{ei}",
                        "type": "text",
                        "x": round(x0 * sx, 2),
                        "y": round(y0 * sy, 2),
                        "w": round(max((x1 - x0) * sx, 40), 2),
                        "h": round(max((y1 - y0) * sy, 20), 2),
                        "text": text,
                        "fontFamily": font,
                        "fontSize": size,
                        "bold": bold,
                        "color": color,
                        "align": "left",
                    }
                )
                ei += 1

        # Images as placeholders
        for ii, img in enumerate(page.get_images(full=True)):
            elements.append(
                {
                    "id": f"p{idx}-img-{ii}",
                    "type": "image",
                    "x": 80,
                    "y": 80 + ii * 40,
                    "w": 320,
                    "h": 200,
                    "label": f"PDF image {ii + 1}",
                }
            )

        title = next((e["text"][:80] for e in elements if e["type"] == "text"), f"Page {idx + 1}")
        slides_out.append(
            {
                "id": f"slide-{idx + 1}",
                "title": title,
                "background": bg,
                "elements": elements,
            }
        )

    doc.close()
    return {
        "sourceType": "pdf",
        "width": SLIDE_W,
        "height": SLIDE_H,
        "slides": slides_out,
        "designKit": {
            "fonts": _font_kit(fonts, display_votes),
            "palette": _palette_from_counts(colors),
        },
    }


@app.get("/api/health")
def health():
    return {"ok": True, "service": "pretty-api"}


@app.post("/api/parse")
async def parse_upload(file: UploadFile = File(...)):
    name = (file.filename or "").lower()
    data = await file.read()
    if not data:
        raise HTTPException(400, "Empty file")
    if len(data) > 40 * 1024 * 1024:
        raise HTTPException(400, "File too large (max 40MB)")

    try:
        if name.endswith(".pptx") or name.endswith(".ppt"):
            if name.endswith(".ppt") and not name.endswith(".pptx"):
                # Try as pptx zip; legacy ppt not supported
                if not zipfile.is_zipfile(io.BytesIO(data)):
                    raise HTTPException(
                        400,
                        "Legacy .ppt is not supported. Please save as .pptx and re-upload.",
                    )
            result = parse_pptx(data)
        elif name.endswith(".pdf"):
            result = parse_pdf(data)
        else:
            raise HTTPException(400, "Unsupported type. Upload .pptx or .pdf")
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(500, f"Parse failed: {e}") from e

    result["fileName"] = file.filename
    result["editable"] = True
    return result


@app.post("/api/export/pptx")
async def export_pptx(payload: dict[str, Any]):
    """Rebuild a PPTX from editable slide JSON."""
    slides = payload.get("slides") or []
    if not slides:
        raise HTTPException(400, "No slides to export")

    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)
    blank = prs.slide_layouts[6]

    for slide in slides:
        s = prs.slides.add_slide(blank)
        for el in slide.get("elements") or []:
            if el.get("type") != "text":
                continue
            x = Inches(float(el.get("x", 0)) / SLIDE_W * 13.333)
            y = Inches(float(el.get("y", 0)) / SLIDE_H * 7.5)
            w = Inches(max(float(el.get("w", 200)) / SLIDE_W * 13.333, 0.5))
            h = Inches(max(float(el.get("h", 40)) / SLIDE_H * 7.5, 0.3))
            box = s.shapes.add_textbox(x, y, w, h)
            tf = box.text_frame
            tf.word_wrap = True
            p = tf.paragraphs[0]
            run = p.add_run()
            run.text = el.get("text") or ""
            run.font.size = Pt(float(el.get("fontSize") or 18))
            run.font.bold = bool(el.get("bold"))
            if el.get("fontFamily"):
                run.font.name = el["fontFamily"]

    buf = io.BytesIO()
    prs.save(buf)
    buf.seek(0)
    from fastapi.responses import StreamingResponse

    return StreamingResponse(
        buf,
        media_type="application/vnd.openxmlformats-officedocument.presentationml.presentation",
        headers={"Content-Disposition": 'attachment; filename="pretty-export.pptx"'},
    )
