"""Generate an ultra-simple, presentation-ready RUSHWISE architecture diagram JPG."""

from pathlib import Path
import math
from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent.parent / "rushwise-architecture.jpg"

W, H = 1600, 900

# Editorial White & Brown Palette
BG = "#FAF7F2"
WHITE = "#FFFFFF"
PARCHMENT = "#F3ECE1"
ESPRESSO = "#241710"
WALNUT = "#4E3728"
CHESTNUT = "#7A5236"
TAUPE = "#7D6452"
BORDER = "#CBB8A1"
DARK_BORDER = "#2C1D14"
CREAM_TEXT = "#FAF7F2"

FONTS_DIR = Path("C:/Windows/Fonts")
f_title = ImageFont.truetype(str(FONTS_DIR / "georgiab.ttf"), 38)
f_sub = ImageFont.truetype(str(FONTS_DIR / "georgiai.ttf"), 20)
f_step_num = ImageFont.truetype(str(FONTS_DIR / "consolab.ttf"), 18)
f_box_title = ImageFont.truetype(str(FONTS_DIR / "georgiab.ttf"), 24)
f_box_body = ImageFont.truetype(str(FONTS_DIR / "segoeui.ttf"), 18)
f_tag = ImageFont.truetype(str(FONTS_DIR / "segoeuib.ttf"), 15)


def centered(draw: ImageDraw.ImageDraw, cx: float, y: float, text: str, font, fill: str) -> None:
    bbox = draw.textbbox((0, 0), text, font=font)
    draw.text((cx - (bbox[2] - bbox[0]) / 2, y), text, font=font, fill=fill)


def arrow(draw: ImageDraw.ImageDraw, x1: int, y1: int, x2: int, y2: int, color: str = ESPRESSO, w: int = 4) -> None:
    draw.line([(x1, y1), (x2, y2)], fill=color, width=w)
    ang = math.atan2(y2 - y1, x2 - x1)
    s = 13
    p1 = (x2 - s * math.cos(ang - math.pi / 6), y2 - s * math.sin(ang - math.pi / 6))
    p2 = (x2 - s * math.cos(ang + math.pi / 6), y2 - s * math.sin(ang + math.pi / 6))
    draw.polygon([(x2, y2), p1, p2], fill=color)


def step_card(
    draw: ImageDraw.ImageDraw,
    x1: int,
    y1: int,
    x2: int,
    y2: int,
    num: str,
    title: str,
    bullets: list[str],
    fill: str = WHITE,
    dark: bool = False,
) -> None:
    outline = DARK_BORDER if dark else BORDER
    draw.rounded_rectangle([x1, y1, x2, y2], radius=10, fill=fill, outline=outline, width=3 if dark else 2)
    cx = (x1 + x2) / 2

    # Step pill
    pill_fill = "#4A3222" if dark else PARCHMENT
    pill_text = "#DFC2A0" if dark else CHESTNUT
    draw.rounded_rectangle([cx - 48, y1 + 22, cx + 48, y1 + 52], radius=4, fill=pill_fill)
    centered(draw, cx, y1 + 27, f"STEP {num}", f_step_num, pill_text)

    title_col = CREAM_TEXT if dark else ESPRESSO
    body_col = "#E4D5C3" if dark else WALNUT

    centered(draw, cx, y1 + 78, title, f_box_title, title_col)
    draw.line([(x1 + 36, y1 + 118), (x2 - 36, y1 + 118)], fill="#4A3222" if dark else "#E4D9CB", width=2)

    start_y = y1 + 140
    for i, b in enumerate(bullets):
        centered(draw, cx, start_y + i * 34, b, f_box_body, body_col)


def main() -> None:
    img = Image.new("RGB", (W, H), BG)
    draw = ImageDraw.Draw(img)

    # Editorial frame
    draw.rectangle([28, 28, W - 28, H - 28], outline=BORDER, width=2)
    draw.line([(28, 128), (W - 28, 128)], fill=DARK_BORDER, width=3)

    draw.text((64, 46), "How RUSHWISE Works", font=f_title, fill=ESPRESSO)
    draw.text((64, 92), "Simple 4-Step Flow: From Kitchen Data to Smart Preparation Plans", font=f_sub, fill=TAUPE)

    draw.rounded_rectangle([W - 350, 56, W - 64, 100], radius=4, fill=ESPRESSO)
    centered(draw, W - 207, 68, "NO SERVER · 100% BROWSER", f_tag, CREAM_TEXT)

    # Top Zone Labels (Offline vs Browser)
    draw.rounded_rectangle([64, 162, 760, 206], radius=4, fill=PARCHMENT, outline=BORDER, width=1)
    centered(draw, 412, 174, "OFFLINE SETUP  (Done Once)", f_tag, CHESTNUT)

    draw.rounded_rectangle([840, 162, W - 64, 206], radius=4, fill=ESPRESSO)
    centered(draw, (840 + W - 64) / 2, 174, "LIVE IN BROWSER  (Instant · Works Offline)", f_tag, CREAM_TEXT)

    # 4 Big Clean Step Cards across the canvas
    y1, y2 = 232, 620
    # Card 1
    step_card(
        draw, 64, y1, 386, y2,
        "01",
        "Restaurant Data",
        [
            "Past orders (CSV)",
            "Kitchen prep & waste",
            "Holidays & promos",
        ],
        fill=WHITE,
    )
    arrow(draw, 392, 426, 434, 426)

    # Card 2
    step_card(
        draw, 440, y1, 760, y2,
        "02",
        "Train ML Models",
        [
            "Random Forest",
            "Rush & Spike Detector",
            "Saved as portable JSON",
        ],
        fill=PARCHMENT,
    )
    arrow(draw, 766, 426, 834, 426, color=ESPRESSO, w=5)

    # Card 3
    step_card(
        draw, 840, y1, 1170, y2,
        "03",
        "Browser Forecast",
        [
            "Predicts rush & orders",
            "Ranks top menu items",
            "Explains why demand rises",
        ],
        fill=WHITE,
    )
    arrow(draw, 1176, 426, 1218, 426)

    # Card 4
    step_card(
        draw, 1224, y1, 1536, y2,
        "04",
        "Kitchen Action",
        [
            "Optimal prep quantity",
            "Shortage & waste alerts",
            "Live What-If simulator",
        ],
        fill=ESPRESSO,
        dark=True,
    )

    # Bottom Simple Summary Bar (Manager Experience)
    draw.rounded_rectangle([64, 672, W - 64, 836], radius=10, fill=PARCHMENT, outline=DARK_BORDER, width=2)
    centered(draw, W / 2, 696, "What the Restaurant Manager Sees", f_box_title, ESPRESSO)
    draw.line([(160, 738), (W - 160, 738)], fill=BORDER, width=2)

    pillars = [
        ("Overview & Forecast", "Expected orders & rush score"),
        ("Kitchen Planner", "Exact units to cook & start time"),
        ("Risk & Alerts", "Prevent stockouts & overcooking"),
        ("Simulation Lab", "Test promos & events instantly"),
    ]
    col_w = (W - 128) / 4
    for idx, (pt, pb) in enumerate(pillars):
        cx = 64 + col_w * idx + col_w / 2
        centered(draw, cx, 756, pt, ImageFont.truetype(str(FONTS_DIR / "segoeuib.ttf"), 19), ESPRESSO)
        centered(draw, cx, 788, pb, ImageFont.truetype(str(FONTS_DIR / "segoeui.ttf"), 16), WALNUT)
        if idx < 3:
            lx = 64 + col_w * (idx + 1)
            draw.line([(lx, 752), (lx, 816)], fill=BORDER, width=2)

    img.save(OUT, format="JPEG", quality=95, subsampling=0)
    print(f"Saved {OUT} ({OUT.stat().st_size / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
