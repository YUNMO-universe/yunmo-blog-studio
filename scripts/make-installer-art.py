import json
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageFilter

ROOT = Path(__file__).resolve().parent.parent
ICON = ROOT / 'assets' / 'png' / 'icon-1024.png'
OUT = ROOT / 'installer' / 'windows'
OUT.mkdir(parents=True, exist_ok=True)
VERSION = json.loads((ROOT / 'package.json').read_text(encoding='utf-8'))['version']

SERIF_BOLD = ('/usr/share/fonts/opentype/noto/NotoSerifCJK-Bold.ttc', 2)
SANS_REGULAR = ('/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc', 2)
SANS_BOLD = ('/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc', 2)

INK = (8, 36, 31)
CREAM = (232, 250, 244)
MUTED = (91, 116, 110)
ACCENT = (11, 148, 148)
CINNABAR = (194, 87, 56)


def font(spec, size):
    path, index = spec
    return ImageFont.truetype(path, size, index=index)


def vertical_gradient(size, top, bottom):
    width, height = size
    image = Image.new('RGB', size, top)
    pixels = image.load()
    for y in range(height):
        t = y / max(1, height - 1)
        color = tuple(round(top[i] * (1 - t) + bottom[i] * t) for i in range(3))
        for x in range(width):
            pixels[x, y] = color
    return image


def glow(image, center, radius, color, alpha=52):
    layer = Image.new('RGBA', image.size, (0, 0, 0, 0))
    draw = ImageDraw.Draw(layer)
    x, y = center
    draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=(*color, alpha))
    layer = layer.filter(ImageFilter.GaussianBlur(radius * 0.55))
    image.alpha_composite(layer) if image.mode == 'RGBA' else image.paste(Image.alpha_composite(image.convert('RGBA'), layer).convert('RGB'))


def line_circle(draw, center, radius, color, width=1):
    x, y = center
    draw.ellipse((x - radius, y - radius, x + radius, y + radius), outline=color, width=width)


# Header banner: paper-like, brand lockup.
header = vertical_gradient((150, 57), (249, 255, 253), (235, 249, 244)).convert('RGBA')
header_draw = ImageDraw.Draw(header)
header_draw.rectangle((0, 54, 150, 57), fill=(*ACCENT, 255))
icon = Image.open(ICON).convert('RGBA').resize((40, 40), Image.Resampling.LANCZOS)
header.alpha_composite(icon, (9, 7))
header_draw = ImageDraw.Draw(header)
header_draw.text((55, 10), '云墨博客工作台', font=font(SANS_BOLD, 13), fill=(*INK, 255))
header_draw.text((56, 30), 'Y U N M O   B L O G   S T U D I O', font=font(SANS_REGULAR, 6), fill=(*MUTED, 255))
header.convert('RGB').save(OUT / 'header.bmp')

# Welcome / finish panel, 164 x 314.
welcome = vertical_gradient((164, 314), (13, 43, 37), (4, 17, 15)).convert('RGBA')
glow(welcome, (128, 40), 88, (56, 211, 196), 70)
glow(welcome, (20, 290), 80, (194, 87, 56), 48)
draw = ImageDraw.Draw(welcome)
line_circle(draw, (82, 112), 87, (206, 250, 236, 30), 1)
line_circle(draw, (82, 112), 68, (206, 250, 236, 22), 1)
icon = Image.open(ICON).convert('RGBA').resize((62, 62), Image.Resampling.LANCZOS)
welcome.alpha_composite(icon, (51, 30))
draw = ImageDraw.Draw(welcome)
draw.text((82, 110), '云墨博客工作台', font=font(SERIF_BOLD, 17), fill=(*CREAM, 255), anchor='ma')
draw.line((54, 141, 110, 141), fill=(*ACCENT, 255), width=2)
tagline = font(SANS_REGULAR, 10)
draw.text((82, 155), '把写作留在本机，', font=tagline, fill=(206, 250, 236, 235), anchor='ma')
draw.text((82, 171), '把发布交给一次同步。', font=tagline, fill=(206, 250, 236, 235), anchor='ma')
label_font = font(SANS_REGULAR, 7)
draw.text((82, 268), 'LOCAL FIRST  ·  GITHUB READY', font=font(SANS_BOLD, 6), fill=(140, 175, 164, 225), anchor='ma')
draw.text((82, 288), f'v{VERSION}', font=label_font, fill=(100, 135, 124, 235), anchor='ma')
welcome.convert('RGB').save(OUT / 'welcome.bmp')

print('installer artwork generated')
