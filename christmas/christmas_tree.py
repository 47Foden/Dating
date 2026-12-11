"""Render a Christmas date reel. Run with --help for stills and audio options."""

import argparse
import io
import math
import os
from pathlib import Path
import shutil
import subprocess
import tokenize

import numpy as np
from PIL import Image, ImageChops, ImageDraw, ImageFilter, ImageFont


WIDTH, HEIGHT, FPS, SECONDS = 1080, 1920, 30, 20
TERMINAL_HEIGHT = 1152
CELL_W, CELL_H = 15, 20
GRID_X, GRID_Y = 37, 177
COLS, ROWS = 67, 45
SEED = 251226
LETTERS = 'MERRYCHRISTMASPORAETORAE'
GOLD = (255, 220, 132)
ICE = (163, 218, 252)
TERMINAL = (8, 16, 28)
SOURCE = Path(__file__).resolve()
ROUTES = (
    ('[A] vs [B]', '취향으로 고른 코스', ('연남동 조명 산책', '따뜻한 저녁 → 핫초코')),
    ('[?]', '트리에서 뽑은 코스', ('성수 소품 구경', '겨울 디저트 → 사진 한 장')),
)


def ramp(start, end, t):
    if start == end:
        return float(t >= start)
    p = min(1, max(0, (t - start) / (end - start)))
    return p * p * (3 - 2 * p)


def tint(color, amount):
    return tuple(round(channel * amount) for channel in color)


def mix(a, b, amount):
    return tuple(round(x + (y - x) * amount) for x, y in zip(a, b))


def font(filename, size, index=0, override=None):
    paths = [Path(override)] if override else []
    paths.extend(
        folder / filename for folder in (
            SOURCE.parent, Path('/usr/share/fonts/truetype/dejavu'),
            Path('/usr/share/fonts/opentype/noto'), Path('/opt/homebrew/share/fonts'),
            Path('/Library/Fonts'), Path.home() / '.local/share/fonts',
        )
    )
    for path in paths:
        if path.is_file():
            return ImageFont.truetype(str(path), size, index=index)
    raise SystemExit(f'Font not found: {filename}. See README.md for font options.')


def conifer(rng):
    points = []
    # Each skirt is a tapered shell; the dense terminal cells hide the back face.
    for bottom, top, widest in ((.38, 3.15, 2.72), (2.05, 4.64, 2.06), (3.68, 6.38, 1.49)):
        for row, height in enumerate(np.arange(bottom, top, .115)):
            fraction = (height - bottom) / (top - bottom)
            radius = widest * (1 - fraction) ** 1.19 + .045
            count = max(9, round(radius * 35))
            for i in range(count):
                angle = math.tau * i / count + row * .19
                edge = 1 + .035 * math.sin(5 * angle + row * .24)
                r = radius * edge
                snow = row == 0 or (row == 1 and rng.random() > .34)
                shadow = (2.05 - .24 < height < 2.05 or 3.68 - .24 < height < 3.68)
                born = 1.2 + 4.55 * (height - .38) / 6 + rng.uniform(0, .24)
                points.append((r * math.cos(angle), height, r * math.sin(angle),
                               angle, snow, shadow, born))
    return np.array(points)


def spiral_lights():
    lights = []
    for i in range(176):
        progress = i / 175
        y = .49 + 5.65 * progress
        bottom, top, radius = ((3.68, 6.38, 1.49) if y >= 3.68 else
                               (2.05, 4.64, 2.06) if y >= 2.05 else (.38, 3.15, 2.72))
        r = radius * (1 - (y - bottom) / (top - bottom)) ** 1.19 + .135
        angle = progress * math.tau * 5.25
        lights.append((r * math.cos(angle), y, r * math.sin(angle)))
    return np.array(lights)


def box_points(width, height, depth):
    points = []
    for x in np.linspace(-width / 2, width / 2, 11):
        for y in np.linspace(0, height, 9):
            for z in (-depth / 2, depth / 2):
                points.append((x, y, z, abs(x) < width * .09 or abs(y - height * .56) < height * .09))
    for z in np.linspace(-depth / 2, depth / 2, 9):
        for y in np.linspace(0, height, 9):
            for x in (-width / 2, width / 2):
                points.append((x, y, z, abs(z) < depth * .10 or abs(y - height * .56) < height * .09))
        for x in np.linspace(-width / 2, width / 2, 11):
            points.append((x, height, z, abs(x) < width * .10 or abs(z) < depth * .11))
    return points


def project(points, angle):
    x, y, z = points[:, :3].T
    c, s = math.cos(angle), math.sin(angle)
    x, z = x * c - z * s, x * s + z * c
    scale = 110 / (1 - z * .035)
    px = WIDTH / 2 + x * scale
    py = 850 - y * scale + z * 23
    return px, py, z


def pack_cells(x, y, z):
    col = ((x - GRID_X) / CELL_W).astype(int)
    row = ((y - GRID_Y) / CELL_H).astype(int)
    keys = row * COLS + col
    order = np.lexsort((z, keys))
    ordered = keys[order]
    visible = order[np.r_[ordered[:-1] != ordered[1:], True]]
    return col, row, visible


class Reel:
    def __init__(self, mono=None, korean=None, korean_index=1):
        self.cell_font = font('DejaVuSansMono-Bold.ttf', 19, override=mono)
        self.mono = font('DejaVuSansMono-Bold.ttf', 23, override=mono)
        # The mono CJK face keeps Hangul literals readable in the editor.
        try:
            self.code_font = font('NotoSansCJK-Regular.ttc', 23, 6)
        except SystemExit:
            self.code_font = font('DejaVuSansMono.ttf', 23, override=mono)
        self.small = font('DejaVuSansMono.ttf', 17, override=mono)
        self.korean = font('NotoSansCJK-Bold.ttc', 27, korean_index, korean)
        self.label = font('NotoSansCJK-Bold.ttc', 24, korean_index, korean)
        self.title = font('NotoSansCJK-Bold.ttc', 48, korean_index, korean)
        rng = np.random.default_rng(SEED)
        self.foliage = conifer(rng)
        self.lights = spiral_lights()
        self.ornaments = self.lights[np.arange(4, 171, 8)] * [1.06, 1, 1.06]
        self.trunk = np.array([
            (.29 * math.cos(a), y, .29 * math.sin(a))
            for y in np.arange(-.48, .67, .09) for a in np.linspace(0, math.tau, 34, endpoint=False)
        ])
        self.gifts = []
        for center, size, color in (
            ((-1.5, -.51, 1.05), (.76, .64, .65), (233, 73, 104)),
            ((1.15, -.51, 1.24), (.82, .55, .67), (77, 149, 236)),
            ((1.47, -.51, -.66), (.64, .68, .61), (215, 232, 245)),
            ((-1.12, -.51, -.95), (.67, .51, .64), (214, 69, 86)),
        ):
            raw = np.array(box_points(*size))
            raw[:, :3] += center
            self.gifts.append((raw, color, size, center))
        self.snow = [
            (layer, rng.uniform(0, WIDTH * 1.18), rng.uniform(0, 1),
             rng.uniform(0, math.tau), rng.integers(0, 3))
            for layer, count in enumerate((68, 48, 29))
            for _ in range(count)
        ]
        self.background = self.make_background()
        self.glyphs = self.make_glyphs()
        self.editor = self.make_editor()

    def make_background(self):
        y, x = np.ogrid[:HEIGHT, :WIDTH]
        pool = np.exp(-(((x - 500) / 550) ** 2 + ((y - 647) / 490) ** 2))
        blue = np.exp(-(((x - 540) / 640) ** 2 + ((y - 936) / 320) ** 2))
        image = np.empty((HEIGHT, WIDTH, 3), dtype=np.uint8)
        for i, (base, green, ground) in enumerate(zip(TERMINAL, (1, 18, 12), (5, 13, 26))):
            image[:, :, i] = base + green * pool + ground * blue
        image[TERMINAL_HEIGHT:] = (13, 19, 31)
        return Image.fromarray(image)

    def make_glyphs(self):
        glyphs = {}
        for letter in set(LETTERS + '01+*o#%x=|().:'):
            tile = Image.new('L', (CELL_W, CELL_H))
            ImageDraw.Draw(tile).text((CELL_W / 2, CELL_H / 2), letter, font=self.cell_font, anchor='mm', fill=255)
            glyphs[letter] = tile
        return glyphs

    def make_editor(self):
        text = SOURCE.read_text(encoding='utf-8')
        lines = text.splitlines()
        tokens = {}
        keywords = set('class def return if else for in import from with as not and or yield while try except'.split())
        for token in tokenize.generate_tokens(io.StringIO(text).readline):
            kind, value, (line, start), (end_line, end), _ = token
            if line != end_line:
                continue
            shade = {
                tokenize.STRING: (148, 206, 163), tokenize.COMMENT: (113, 139, 165),
                tokenize.NUMBER: (244, 182, 125), tokenize.OP: (163, 188, 217),
            }.get(kind)
            if value in keywords:
                shade = (214, 163, 249)
            elif kind == tokenize.NAME and value.isupper():
                shade = (136, 204, 243)
            if shade:
                tokens.setdefault(line, []).append((start, end, shade))
        # Exactly the source used to make the reel, with its original line numbers.
        excerpts = [
            ('def conifer', 23), ('def spiral_lights', 25), ('def decorations', 28),
            ('def recommendation_cards', 27),
        ]
        pitch = 29
        painted = Image.new('RGB', (WIDTH - 90, sum(length for _, length in excerpts) * pitch), (13, 19, 31))
        draw = ImageDraw.Draw(painted)
        row = 0
        for marker, length in excerpts:
            start_line = next(i for i, line in enumerate(lines) if line.lstrip().startswith(marker))
            for i in range(start_line, min(start_line + length, len(lines))):
                line = lines[i]
                y = row * pitch
                draw.text((53, y + 2), f'{i + 1:>3}', font=self.small, fill=(93, 114, 141), anchor='rt')
                draw.text((79, y), line, font=self.code_font, fill=(201, 216, 237))
                for left, right, color in tokens.get(i + 1, []):
                    draw.text((79 + self.code_font.getlength(line[:left]), y), line[left:right], font=self.code_font, fill=color)
                row += 1
        return painted

    def cell(self, cells, col, row, depth, letter, color):
        if 0 <= col < COLS and 0 <= row < ROWS:
            key = int(row * COLS + col)
            old = cells.get(key)
            if old is None or depth >= old[0]:
                cells[key] = (depth, letter, color)

    def foliage_cells(self, cells, t, angle, fade):
        current = self.foliage[self.foliage[:, 6] <= t]
        if not current.size:
            return
        age = t - current[:, 6]
        rising = current[:, :3].copy()
        rising[:, 1] -= .29 * np.maximum(0, 1 - age / .27) ** 2
        x, y, z = project(rising, angle)
        cols, rows, ids = pack_cells(x, y, z)
        for i in ids:
            _, height, _, face, snow, shadow, _ = current[i]
            light = max(0, math.cos(face - angle + .61) * -.55 + math.sin(face + angle) * .38 + .37)
            shade = max(.12, min(1, light + height * .035))
            green = mix((19, 91, 54), (172, 247, 154), shade)
            if shadow:
                green = tint(green, .42)
            if snow:
                green = mix((75, 132, 120), (226, 254, 245), shade)
            birth = max(0, 1 - age[i] / .21)
            color = tint(mix(green, (250, 255, 242), birth ** .6), fade)
            letter = LETTERS[(i * 7 + int(height * 8)) % len(LETTERS)]
            self.cell(cells, cols[i], rows[i], z[i], letter, color)

    def points(self, cells, points, angle, draw_point):
        if not len(points):
            return
        x, y, z = project(points, angle)
        cols, rows, ids = pack_cells(x, y, z)
        for i in ids:
            letter, color = draw_point(i, z[i])
            self.cell(cells, cols[i], rows[i], z[i], letter, color)

    def decorations(self, cells, time, angle, fade):
        active = max(0, min(176, int((time - 6) / 4 * 176 + 1e-7)))
        self.points(cells, self.lights[:active], angle, lambda i, depth: (
            '*' if i % 3 else 'o', tint(GOLD, fade * (.69 + .31 * math.sin(9 * time + i * .47) ** 2))
        ))
        ornaments = max(0, int((time - 6.32) * 5.8))
        self.points(cells, self.ornaments[:ornaments], angle, lambda i, depth: (
            'o', tint((251, 104, 119) if i % 3 else GOLD, fade * (.76 + .24 * math.sin(time * 3 + i) ** 2))
        ))
        for index, (box, body, size, center) in enumerate(self.gifts):
            reveal = ramp(10.6 + index * .52, 11.04 + index * .52, time)
            if not reveal:
                continue
            points = box.copy()
            points[:, 1] -= (1 - reveal) * .34
            self.points(cells, points, angle, lambda i, depth: (
                '+' if box[i, 3] else '#',
                tint(GOLD if box[i, 3] else body, fade * reveal * (.75 + .23 * min(1, (depth + 2.5) / 5))),
            ))
            knot = np.array([[center[0], center[1] + size[1] + .105, center[2]]])
            self.points(cells, knot, angle, lambda i, depth: ('x', tint(GOLD, fade * reveal)))
        return active

    def floor(self, draw, t):
        strength = ramp(.06, .94, t) * (1 - ramp(19.4, 19.94, t))
        if not strength:
            return
        for row, y in enumerate((800, 818, 842, 872, 910, 955, 1007)):
            step = 42 + row * 11
            half = min(470, 190 + row * 49)
            for i, x in enumerate(range(540 - half, 541 + half, step)):
                draw.text((x, y), '+' if i % 4 == 0 else '·', font=self.small,
                          fill=tint((41, 100, 161), strength * (.51 + .35 * row / 7)), anchor='mm')
        line = tint((26, 53, 88), strength)
        for x in range(32, WIDTH - 30, 127):
            draw.line((540 + (x - 540) * .26, 788, x, 1009), fill=line)

    def snowfall(self, draw, t, foreground=False):
        for layer, x0, y0, phase, kind in self.snow:
            if (layer == 2) != foreground:
                continue
            y = 53 + ((y0 + (layer + 1) * t / SECONDS) % 1) * 1054
            x = (x0 + (layer + 1) * 17 * math.sin(math.tau * t / SECONDS + phase)) % (WIDTH * 1.18) - 45
            if not 36 < x < WIDTH - 36:
                continue
            power = (.65 + .35 * math.sin(phase + math.tau * (layer + 1) * t / SECONDS) ** 2)
            color = tint((81 + 45 * layer, 110 + 45 * layer, 150 + 35 * layer), power)
            if layer == 2 and kind == 2:
                draw.text((x, y), '+', font=self.small, fill=color, anchor='mm')
            else:
                radius = 1 + .55 * layer
                draw.ellipse((x - radius, y - radius, x + radius, y + radius), fill=color)

    def star(self, image, t, fade):
        power = ramp(10.2, 10.56, t) * fade
        if not power:
            return
        draw = ImageDraw.Draw(image)
        x, y = 540, 151
        for i, radius in enumerate((65, 43, 27)):
            for j in range(8):
                angle = j * math.tau / 8
                factor = radius * (.75 + .25 * math.sin(t * 5 + i))
                draw.line((x + 20 * math.cos(angle), y + 20 * math.sin(angle),
                           x + factor * math.cos(angle), y + factor * math.sin(angle)),
                          fill=tint(GOLD, power * (.34 - i * .057)), width=2)
        points = [
            (x + math.sin(i * math.pi / 5) * (30 if i % 2 == 0 else 12),
             y - math.cos(i * math.pi / 5) * (30 if i % 2 == 0 else 12))
            for i in range(10)
        ]
        draw.polygon(points, fill=tint(GOLD, power), outline=tint((255, 246, 198), power))

    def mode_badges(self, draw, t, fade):
        if t >= 13.2:
            return
        for i, (icon, label, subtitle, color) in enumerate((
            ('[A] vs [B]', '밸런스 게임', '조명 산책 / 실내', ICE),
            ('[?]', '랜덤 뽑기', '트리 장식 하나', GOLD),
        )):
            reveal = ramp(7.06 + i * .7, 7.5 + i * .7, t) * (1 - ramp(12.35, 13.2, t)) * fade
            if not reveal:
                continue
            left = 58 if i == 0 else 825
            glow = reveal * (.58 + .42 * (ramp(8.3, 8.55, t) if i == 0 else
                                          .5 + .5 * math.sin(t * 35) if t < 9.5 else 1))
            draw.rounded_rectangle((left, 382, left + 197, 520), radius=19,
                                   fill=mix(TERMINAL, (13, 25, 40), reveal), outline=tint(color, glow * .56), width=2)
            if i == 0:
                chosen = ramp(8.25, 8.55, t)
                draw.text((left + 54, 415), '[A]', font=self.mono,
                          fill=tint(mix(ICE, GOLD, chosen), reveal), anchor='mm')
                draw.text((left + 98, 415), 'vs', font=self.small, fill=tint(ICE, reveal * .65), anchor='mm')
                draw.text((left + 142, 415), '[B]', font=self.mono,
                          fill=tint(ICE, reveal * (1 - .65 * chosen)), anchor='mm')
            else:
                display = ('[1]', '[2]', '[3]')[int(t * 12) % 3] if 8 < t < 9.5 else icon
                draw.text((left + 98, 415), display, font=self.mono, fill=tint(color, glow), anchor='mm')
            draw.text((left + 98, 454), label, font=self.label, fill=tint((241, 248, 251), reveal), anchor='mm')
            draw.text((left + 98, 493), subtitle, font=self.label, fill=tint(color, glow * .84), anchor='mm')

    def recommendation_cards(self, draw, t, fade):
        title_text = '크리스마스 데이트, 어떻게 고를래?'
        if t < 12.6:
            return
        count = min(len(title_text), max(1, int((t - 12.6) / 2.24 * len(title_text))))
        draw.text((540, 102), title_text[:count], font=self.title, anchor='mm', fill=tint(GOLD, fade))
        for i, (icon, label, stops) in enumerate(ROUTES):
            reveal = fade * ramp(14.5 + i * .25, 15.17 + i * .25, t)
            if not reveal:
                continue
            left = 64 + i * 480
            color = ICE if i == 0 else GOLD
            draw.rounded_rectangle((left, 931, left + 456, 1050), 16,
                                   fill=mix(TERMINAL, (13, 28, 43), reveal), outline=tint(color, reveal * .45), width=2)
            draw.text((left + 19, 950), icon, font=self.small, fill=tint(color, reveal))
            draw.text((left + 154, 944), label, font=self.label, fill=tint(color, reveal))
            for line, stop in enumerate(stops):
                draw.text((left + 19, 980 + line * 29), stop, font=self.label, fill=tint((232, 242, 247), reveal))
        if t >= 15.6:
            draw.text((540, 1081), 'MERRY CHRISTMAS 2026', font=self.small,
                      fill=tint(GOLD, fade * ramp(15.6, 16.1, t) * .79), anchor='mm')

    def terminal_ui(self, draw, t, angle, active, cell_count):
        draw.rounded_rectangle((26, 25, 1053, 1133), radius=26, outline=(43, 67, 91), width=2)
        for i, color in enumerate(((236, 119, 132), (232, 188, 105), (114, 207, 157))):
            draw.ellipse((51 + i * 19, 46, 61 + i * 19, 56), fill=color)
        draw.text((130, 41), 'christmas_tree.py', font=self.small, fill=(132, 163, 197))
        draw.text((1029, 41), f't {t:05.2f}s', font=self.small, fill=GOLD, anchor='rt')
        draw.line((48, 73, 1032, 73), fill=(39, 62, 85))
        draw.text((49, 1100), '@porae_torae', font=self.small, fill=(216, 229, 246))
        shown_angle = math.degrees(angle) % 360 if cell_count else 0
        draw.text((1030, 1100), f'ROT {shown_angle:05.1f}°   LIGHTS {active:03d}/176   CHARS {cell_count:04d}',
                  font=self.small, fill=(146, 173, 202), anchor='rt')

    def editor_panel(self, image, t):
        draw = ImageDraw.Draw(image)
        draw.line((0, TERMINAL_HEIGHT, WIDTH, TERMINAL_HEIGHT), fill=(47, 69, 95), width=2)
        draw.rectangle((0, TERMINAL_HEIGHT + 2, WIDTH, TERMINAL_HEIGHT + 70), fill=(19, 28, 44))
        draw.rounded_rectangle((42, TERMINAL_HEIGHT + 14, 354, TERMINAL_HEIGHT + 67),
                               radius=12, fill=(13, 19, 31))
        draw.text((60, TERMINAL_HEIGHT + 34), 'PY', font=self.small, fill=ICE)
        draw.text((106, TERMINAL_HEIGHT + 31), 'christmas_tree.py', font=self.mono, fill=(228, 237, 251))
        led = mix((28, 91, 68), (113, 232, 165), .35 + .65 * math.sin(t * math.pi * 2) ** 2)
        draw.ellipse((814, TERMINAL_HEIGHT + 32, 827, TERMINAL_HEIGHT + 45), fill=led)
        draw.text((1031, TERMINAL_HEIGHT + 29), 'running · 30 fps', font=self.small, fill=(157, 215, 183), anchor='rt')
        panel_y = TERMINAL_HEIGHT + 87
        panel_h = HEIGHT - panel_y - 38
        scroll_limit = self.editor.height - panel_h
        offset = round(np.interp(t, [0, 6, 10.2, 15.6, 20], [0, 515, 1140, 1790, scroll_limit]))
        panel = self.editor.crop((0, offset, self.editor.width, offset + panel_h))
        reset = ramp(19.42, 19.94, t)
        if reset:
            panel = Image.blend(panel, self.editor.crop((0, 0, self.editor.width, panel_h)), reset)
        image.paste(panel, (45, panel_y))
        draw.line((110, panel_y, 110, HEIGHT - 31), fill=(35, 48, 67))
        draw.line((42, HEIGHT - 34, WIDTH - 42, HEIGHT - 34), fill=(36, 53, 76))
        draw.text((46, HEIGHT - 27), 'PYTHON', font=self.small, fill=(119, 149, 180))
        draw.text((1035, HEIGHT - 27), '1080 × 1920   UTF-8', font=self.small, fill=(119, 149, 180), anchor='rt')

    def frame(self, t):
        image = self.background.copy()
        draw = ImageDraw.Draw(image)
        self.floor(draw, t)
        self.snowfall(draw, t)
        angle = .4 + math.tau * t / 20
        fade = 1 - ramp(19.4, 19.86, t)
        cells = {}
        active = 0
        if fade:
            shoulder = ramp(.6, 1.35, t)
            if shoulder:
                trunk = self.trunk.copy()
                trunk[:, 1] -= .9 * (1 - shoulder)
                self.points(cells, trunk, angle, lambda i, z: (
                    '|' if i % 5 else '1', tint((154, 102, 77), fade * shoulder * (.73 + .27 * (z + .3) / .6))
                ))
            self.foliage_cells(cells, t, angle, fade)
            active = self.decorations(cells, t, angle, fade)
            # Bloom is blurred separately; the terminal characters stay sharp.
            art = Image.new('RGB', (WIDTH, TERMINAL_HEIGHT))
            for key, (_, letter, color) in cells.items():
                row, col = divmod(key, COLS)
                art.paste(color, (GRID_X + col * CELL_W, GRID_Y + row * CELL_H,
                                  GRID_X + (col + 1) * CELL_W, GRID_Y + (row + 1) * CELL_H), self.glyphs[letter])
            self.star(art, t, fade)
            if cells:
                glow = art.resize((WIDTH // 4, TERMINAL_HEIGHT // 4)).filter(ImageFilter.GaussianBlur(2.2))
                panel = image.crop((0, 0, WIDTH, TERMINAL_HEIGHT))
                panel = ImageChops.add(panel, glow.resize(panel.size), scale=1)
                image.paste(ImageChops.add(panel, art), (0, 0))
        self.snowfall(draw, t, foreground=True)
        self.mode_badges(draw, t, fade)
        if t < 19.4:
            self.recommendation_cards(draw, t, 1)
        elif t < 19.72:
            panel = image.crop((0, 0, WIDTH, TERMINAL_HEIGHT))
            overlay = panel.copy()
            self.recommendation_cards(ImageDraw.Draw(overlay), t, 1)
            image.paste(Image.blend(overlay, panel, ramp(19.4, 19.72, t)), (0, 0))
        self.terminal_ui(draw, t, angle, round(active * fade), len(cells))
        self.editor_panel(image, t)
        return image


def render_video(reel, destination, audio=None, music_start=0):
    ffmpeg = shutil.which('ffmpeg')
    if not ffmpeg:
        raise SystemExit('FFmpeg is required for MP4 rendering.')
    args = [
        ffmpeg, '-hide_banner', '-loglevel', 'error', '-y',
        '-f', 'rawvideo', '-pixel_format', 'rgb24', '-video_size', f'{WIDTH}x{HEIGHT}',
        '-framerate', str(FPS), '-i', 'pipe:0',
    ]
    if audio:
        args.extend(('-ss', str(music_start), '-i', str(audio), '-map', '0:v:0', '-map', '1:a:0',
                     '-af', 'apad,afade=t=in:st=0:d=0.25,afade=t=out:st=19.45:d=0.55',
                     '-c:a', 'aac', '-b:a', '192k'))
    else:
        args.append('-an')
    args.extend(('-t', str(SECONDS), '-c:v', 'libx264', '-pix_fmt', 'yuv420p',
                 '-preset', 'fast', '-crf', '19', '-threads', '4', '-movflags', '+faststart'))
    destination.parent.mkdir(parents=True, exist_ok=True)
    unfinished = destination.with_name(destination.stem + '.rendering.mp4')
    try:
        with subprocess.Popen([*args, str(unfinished)], stdin=subprocess.PIPE) as process:
            try:
                for i in range(FPS * SECONDS):
                    process.stdin.write(reel.frame(i / FPS).tobytes())
                    if i % (FPS * 4) == 0:
                        print(f'Rendered {i}/{FPS * SECONDS} frames', flush=True)
            finally:
                process.stdin.close()
            if process.wait():
                raise SystemExit('FFmpeg could not encode the reel.')
        unfinished.replace(destination)
    finally:
        unfinished.unlink(missing_ok=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--output', type=Path, default=SOURCE.with_name('christmas_date.mp4'))
    parser.add_argument('--frame', type=float, help='Export one PNG still at this timestamp.')
    parser.add_argument('--music', type=Path, help='Optional audio file you have permission to use.')
    parser.add_argument('--music-start', type=float, default=0, help='Start offset in the audio, in seconds.')
    parser.add_argument('--mono-font', default=os.environ.get('CHRISTMAS_MONO_FONT'))
    parser.add_argument('--korean-font', default=os.environ.get('CHRISTMAS_KOREAN_FONT'))
    parser.add_argument('--korean-index', type=int, default=None, help='Face index, when using a font collection.')
    args = parser.parse_args()
    if args.frame is not None and not 0 <= args.frame < SECONDS:
        parser.error('--frame must be between 0 and 20 seconds, excluding 20.')
    if args.music and not args.music.is_file():
        parser.error('--music must point to an existing audio file.')
    if args.music_start < 0 or (args.music_start and not args.music):
        parser.error('--music-start requires --music and a nonnegative offset.')
    korean_index = args.korean_index if args.korean_index is not None else (0 if args.korean_font else 1)
    reel = Reel(args.mono_font, args.korean_font, korean_index)
    if args.frame is not None:
        output = args.output if args.output.suffix == '.png' else args.output.with_suffix('.png')
        output.parent.mkdir(parents=True, exist_ok=True)
        reel.frame(args.frame).save(output)
    else:
        render_video(reel, args.output, args.music, args.music_start)


if __name__ == '__main__':
    main()
