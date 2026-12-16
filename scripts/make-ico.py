from pathlib import Path
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
image = Image.open(ROOT / 'assets' / 'png' / 'icon-1024.png').convert('RGBA')
image.save(
    ROOT / 'assets' / 'icon.ico',
    format='ICO',
    sizes=[(16, 16), (24, 24), (32, 32), (48, 48), (64, 64), (128, 128), (256, 256)],
    bitmap_format='bmp',
)
print('icon.ico written')
