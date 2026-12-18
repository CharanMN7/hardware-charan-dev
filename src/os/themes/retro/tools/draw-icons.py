"""Draw the retro theme's colour icons (Mac OS 9 manner) into ../icons.txt.

Usage: python3 -I draw-icons.py [preview.png]   (Pillow only for the optional preview sheet)

Every drawing is original: simple masks (rectangles, polygons, ellipses) filled with colours from the
Mac 8-bit system palette, each with a 1 px dark outline, a highlight on its top/left inner edge and a
shade on its bottom/right inner edge (light from the top left), plus details drawn on top. Each name of
the shared vocabulary gets a 32 x 32 and a separately drawn 16 x 16. The palette letters are the kit's
(icon-kit.tsx PALETTE); icons.txt is what the theme ships, this script is how it was made.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, "..", "icons.txt")

# One character per colour: the Mac 8-bit system palette (6x6x6 cube + grey ramp), '~' a soft shadow.
PALETTE = {
    "~": (0, 0, 0, 77),
    "k": "000000", "K": "222222", "=": "444444", "0": "555555", "9": "666666", "8": "777777", "7": "888888",
    "6": "999999", "5": "AAAAAA", "4": "BBBBBB", "3": "CCCCCC", "2": "DDDDDD", "1": "EEEEEE", "w": "FFFFFF",
    "L": "CCCCFF", "l": "9999FF", "m": "6666CC", "M": "333399", "N": "000066",
    "q": "CCFFFF", "b": "99CCFF", "c": "3399FF", "B": "0066CC", "D": "003399",
    "t": "66CCCC", "T": "339999", "u": "006666",
    "h": "CCFFCC", "g": "66CC66", "G": "339933", "H": "006600",
    "y": "FFFFCC", "Y": "FFFF66", "j": "FFCC33", "J": "CC9900", "o": "FFCC99", "O": "FF9933", "e": "CC6600",
    "x": "CC9966", "X": "996633", "z": "663300",
    "p": "FFCCCC", "r": "FF6666", "R": "CC0000", "s": "990000",
    "v": "CC99FF", "V": "9966CC", "i": "663399",
}


# ------------------------------------------------------------------ masks

def rect(x0, y0, x1, y1):
    """Inclusive rectangle."""
    return {(x, y) for x in range(x0, x1 + 1) for y in range(y0, y1 + 1)}


def poly(pts):
    """Pixels whose centres fall inside the polygon (even-odd), plus the vertices' own pixels."""
    out = set()
    ys = [p[1] for p in pts]
    for y in range(int(min(ys)), int(max(ys)) + 1):
        cy = y + 0.5
        xs = []
        n = len(pts)
        for i in range(n):
            (ax, ay), (bx, by) = pts[i], pts[(i + 1) % n]
            if (ay <= cy < by) or (by <= cy < ay):
                xs.append(ax + (cy - ay) * (bx - ax) / (by - ay))
        xs.sort()
        for a, b in zip(xs[::2], xs[1::2]):
            for x in range(int(round(a)), int(round(b))):
                out.add((x, y))
    return out


def ellipse(cx, cy, rx, ry):
    """Pixels whose centres are inside the ellipse; cx, cy may be half-integers."""
    out = set()
    for y in range(int(cy - ry) - 1, int(cy + ry) + 2):
        for x in range(int(cx - rx) - 1, int(cx + rx) + 2):
            dx = (x + 0.5 - cx) / rx
            dy = (y + 0.5 - cy) / ry
            if dx * dx + dy * dy <= 1.0:
                out.add((x, y))
    return out


def rrect(x0, y0, x1, y1, r=1):
    """Rounded rectangle: cut r pixels diagonally off each corner."""
    m = rect(x0, y0, x1, y1)
    for i in range(r):
        for j in range(r - i):
            for (cx, sx) in ((x0, 1), (x1, -1)):
                for (cy, sy) in ((y0, 1), (y1, -1)):
                    m.discard((cx + sx * i, cy + sy * j))
    return m


def line_px(x0, y0, x1, y1):
    pts = []
    dx, dy = abs(x1 - x0), -abs(y1 - y0)
    sx, sy = (1 if x0 < x1 else -1), (1 if y0 < y1 else -1)
    err = dx + dy
    while True:
        pts.append((x0, y0))
        if x0 == x1 and y0 == y1:
            break
        e2 = 2 * err
        if e2 >= dy:
            err += dy
            x0 += sx
        if e2 <= dx:
            err += dx
            y0 += sy
    return set(pts)


def thick(pts, w=2):
    out = set()
    for (x, y) in pts:
        for dx in range(w):
            for dy in range(w):
                out.add((x + dx, y + dy))
    return out


N4 = ((1, 0), (-1, 0), (0, 1), (0, -1))


# ------------------------------------------------------------------ canvas

class Canvas:
    def __init__(self, n):
        self.n = n
        self.p = [["."] * n for _ in range(n)]

    def put(self, x, y, c):
        if 0 <= x < self.n and 0 <= y < self.n:
            self.p[y][x] = c

    def get(self, x, y):
        return self.p[y][x] if 0 <= x < self.n and 0 <= y < self.n else "."

    def fill(self, mask, c):
        for (x, y) in mask:
            self.put(x, y, c)
        return self

    def dots(self, pts, c):
        for (x, y) in pts:
            self.put(x, y, c)
        return self

    def line(self, x0, y0, x1, y1, c):
        return self.dots(line_px(x0, y0, x1, y1), c)

    def shape(self, mask, face, hi=None, lo=None, ink="k", hi2=None, lo2=None):
        """Fill a mask with an outline (ink), a top-left inner highlight and a bottom-right inner shade."""
        edge = {(x, y) for (x, y) in mask if any((x + dx, y + dy) not in mask for dx, dy in N4)}
        inner = mask - edge
        self.fill(mask, face)
        if lo:
            self.fill({(x, y) for (x, y) in inner if (x + 1, y) not in inner or (x, y + 1) not in inner}, lo)
        if hi:
            self.fill({(x, y) for (x, y) in inner if (x - 1, y) not in inner or (x, y - 1) not in inner}, hi)
        if hi2 or lo2:
            core = {(x, y) for (x, y) in inner if all((x + dx, y + dy) in inner for dx, dy in N4)}
            if lo2:
                self.fill({(x, y) for (x, y) in core if (x + 1, y) not in core or (x, y + 1) not in core}, lo2)
            if hi2:
                self.fill({(x, y) for (x, y) in core if (x - 1, y) not in core or (x, y - 1) not in core}, hi2)
        if ink:
            self.fill(edge, ink)
        return self

    def shadow(self, mask, dx=1, dy=1, c="~"):
        """A soft shadow offset from a mask, only where the canvas is still empty."""
        for (x, y) in mask:
            if self.get(x + dx, y + dy) == ".":
                self.put(x + dx, y + dy, c)
        return self

    def rows(self):
        return ["".join(r) for r in self.p]


ICONS = {}


def icon(name, size):
    def deco(f):
        c = Canvas(size)
        f(c)
        ICONS[(name, size)] = c
        return f
    return deco


# ------------------------------------------------------------------ shared parts

def page(c, x0, y0, x1, y1, ear=None, face="w", lo="2", shadow=True):
    """A sheet of paper with a folded top-right corner."""
    n = c.n
    ear = ear if ear is not None else (6 if n == 32 else 3)
    m = poly([(x0, y0), (x1 - ear + 1, y0), (x1 + 1, y0 + ear), (x1 + 1, y1 + 1), (x0, y1 + 1)])
    if shadow:
        c.shadow(m, 1, 1)
    c.shape(m, face, None, lo)
    # the fold: a small triangle, light grey, outlined
    fold = poly([(x1 - ear + 1, y0), (x1 + 1, y0 + ear), (x1 - ear + 1, y0 + ear)])
    c.fill(fold, "3")
    c.line(x1 - ear + 1, y0, x1 - ear + 1, y0 + ear, "k")
    c.line(x1 - ear + 1, y0 + ear, x1, y0 + ear, "k")
    c.line(x1 - ear + 1, y0, x1 + 1, y0 + ear, "k")
    return m


def folder(c, x0, y0, x1, y1, face="l", hi="L", lo="m", ink="k", tab=None):
    """The folder: a tab at the top left over a body (front view)."""
    n = c.n
    tab = tab if tab is not None else (11 if n == 32 else 6)
    th = 3 if n == 32 else 2
    back = poly([(x0, y0 + th), (x0 + 1, y0), (x0 + tab, y0), (x0 + tab + th, y0 + th), (x1 + 1, y0 + th), (x1 + 1, y1 + 1), (x0, y1 + 1)])
    c.shadow(back, 1, 1)
    c.shape(back, face, hi, lo, ink)
    # the front flap's top edge: a lighter line across, under the tab
    fy = y0 + th + (3 if n == 32 else 2)
    c.line(x0 + 1, fy, x1 - 1, fy, hi)
    c.line(x0 + 1, fy - 1, x1 - 1, fy - 1, lo)
    return back


def text_lines(c, x0, x1, ys, col="6", step=None):
    for i, y in enumerate(ys):
        e = x1 - (i * 3 % 5 if c.n == 32 else (i % 2) * 2)
        c.line(x0, y, e, y, col)


def platinum_box(c, x0, y0, x1, y1, face="2", hi="w", lo="6", ink="k", r=1):
    m = rrect(x0, y0, x1, y1, r)
    c.shape(m, face, hi, lo, ink)
    return m


# ------------------------------------------------------------------ 32 px

@icon("computer", 32)
def _(c):
    mon = rrect(5, 2, 26, 21, 2)
    c.shadow(mon, 1, 1)
    c.shape(mon, "2", "w", "5", hi2="1", lo2="3")
    scr = rect(8, 5, 23, 16)
    c.shape(scr, "B", "c", "D", "k")
    c.fill(rect(9, 6, 22, 15), "D")
    c.fill(rect(9, 6, 22, 8), "B")
    c.line(10, 7, 15, 7, "c")
    c.dots({(11, 11), (12, 11), (13, 11), (11, 12)}, "b")  # a little glow on the glass
    c.line(8, 19, 11, 19, "6")
    c.dots({(23, 19)}, "g")
    c.dots({(22, 19)}, "6")
    neck = rect(12, 22, 19, 23)
    c.shape(neck, "3", None, "6")
    base = rrect(7, 24, 24, 26, 1)
    c.shadow(base, 1, 1)
    c.shape(base, "2", "w", "6")
    kb = poly([(3, 27), (28, 27), (29, 30), (2, 30)])
    c.shadow(kb, 1, 1)
    c.shape(kb, "2", "w", "6")
    for x in range(5, 27, 2):
        c.put(x, 28, "7")


@icon("drive", 32)
def _(c):
    top = poly([(4, 11), (9, 7), (28, 7), (28, 8), (24, 12), (4, 12)])
    body = rect(3, 11, 28, 22)
    full = poly([(3, 11), (8, 6), (29, 6), (29, 18), (25, 23), (3, 23)])
    c.shadow(full, 1, 1)
    c.shape(full, "3", "w", "6")
    # top face lighter, right face darker
    c.fill(poly([(4, 11), (9, 7), (28, 7), (24, 11)]), "1")
    c.fill(poly([(25, 11), (28, 8), (28, 18), (25, 21)]), "5")
    c.line(4, 11, 24, 11, "k")
    c.line(24, 11, 28, 7, "k")
    c.line(24, 11, 24, 22, "k")
    c.line(4, 12, 23, 12, "w")
    c.line(4, 22, 23, 22, "6")
    # front: a slot and the activity light
    c.line(7, 17, 18, 17, "0")
    c.line(7, 18, 18, 18, "w")
    c.dots({(20, 17), (21, 17)}, "g")
    c.dots({(20, 18), (21, 18)}, "G")
    c.line(5, 14, 9, 14, "6")


@icon("folder", 32)
def _(c):
    folder(c, 2, 7, 28, 26)


@icon("folder-open", 32)
def _(c):
    back = poly([(2, 10), (3, 7), (13, 7), (16, 10), (27, 10), (27, 26), (2, 26)])
    c.shadow(back, 1, 1)
    c.shape(back, "m", "l", "M")
    c.fill(rect(4, 12, 25, 13), "M")
    # a sheet of paper standing inside
    c.shape(rect(6, 11, 22, 20), "w", None, "2")
    text_lines(c, 8, 20, [13, 15, 17])
    front = poly([(2, 26), (6, 16), (31, 16), (27, 26)])
    c.shadow(front, 1, 1)
    c.shape(front, "l", "L", "m")


@icon("document", 32)
def _(c):
    page(c, 6, 2, 25, 29)
    text_lines(c, 9, 21, [11, 14, 17, 20, 23])


@icon("text", 32)
def _(c):
    page(c, 6, 2, 25, 29)
    # a big serif A, then lines of text
    a = poly([(13, 7), (15, 7), (19, 16), (17, 16), (16, 13), (12, 13), (11, 16), (9, 16)])
    c.fill(a, "D")
    c.fill(rect(13, 10, 15, 11), "w")
    c.put(14, 9, "w")
    text_lines(c, 9, 21, [19, 22, 25], "6")


@icon("image", 32)
def _(c):
    page(c, 5, 2, 26, 29)
    frame = rect(8, 9, 23, 24)
    c.shape(frame, "b", None, None, "k")
    c.fill(rect(9, 10, 22, 17), "b")
    c.fill(rect(9, 10, 22, 11), "L")
    sun = ellipse(19, 13.5, 2, 2)
    c.fill(sun, "Y")
    hill = poly([(9, 20), (13, 15), (17, 19), (19, 17), (23, 21), (23, 24), (9, 24)])
    c.fill(hill & rect(9, 10, 22, 23), "g")
    c.fill(poly([(9, 21), (13, 17), (16, 20), (9, 24)]) & rect(9, 10, 22, 23), "G")
    c.line(13, 15, 13, 15, "h")


def can(c, full=False):
    body = poly([(7, 9), (24, 9), (23, 29), (8, 29)])
    c.shadow(body, 1, 1)
    c.shape(body, "3", "w", "6", hi2="1", lo2="5")
    for x in (11, 15, 19):
        c.line(x, 11, x, 27, "7")
        c.line(x + 1, 11, x + 1, 27, "w")
    if full:
        # papers sticking out, then a lid sitting askew
        c.shape(poly([(7, 10), (9, 5), (15, 6), (14, 10)]), "w", None, "2")
        c.shape(poly([(15, 10), (18, 6), (24, 8), (23, 11)]), "y", None, "3")
        c.line(9, 8, 13, 8, "6")
        lid = poly([(3, 3), (27, 8), (27, 12), (3, 7)])
        c.shadow(lid, 1, 1)
        c.shape(lid, "2", "w", "6")
        c.shape(poly([(12, 1), (18, 2), (18, 5), (12, 4)]), "3", "w", "6")
    else:
        lid = rrect(5, 6, 26, 9, 1)
        c.shadow(lid, 1, 1)
        c.shape(lid, "2", "w", "6")
        c.shape(rrect(12, 3, 19, 6, 1), "3", "w", "6")
        c.fill(rect(14, 5, 17, 5), "6")


@icon("trash-empty", 32)
def _(c):
    can(c)


@icon("trash-full", 32)
def _(c):
    can(c, True)


@icon("settings", 32)
def _(c):
    panel = rrect(3, 5, 28, 27, 2)
    c.shadow(panel, 1, 1)
    c.shape(panel, "2", "w", "6", hi2="1", lo2="3")
    for i, (x, knob) in enumerate(((9, 18), (16, 11), (23, 21))):
        c.fill(rect(x - 1, 9, x, 24), "0")
        c.line(x - 1, 9, x - 1, 24, "8")
        c.line(x + 1, 9, x + 1, 24, "w")
        k = rect(x - 3, knob - 2, x + 2, knob + 1)
        c.shape(k, "l", "L", "M")
        c.line(x - 2, knob - 1 + 1, x + 1, knob - 1 + 1, "M")
    c.line(5, 26, 26, 26, "5")


@icon("notes", 32)
def _(c):
    pad = rect(5, 4, 26, 29)
    c.shadow(pad, 1, 1)
    c.shape(pad, "Y", "y", "j")
    c.fill(rect(6, 8, 25, 28), "y")
    c.fill(rect(6, 5, 25, 7), "j")
    c.line(6, 7, 25, 7, "J")
    for y in range(11, 28, 3):
        c.line(7, y, 24, y, "b")
    c.line(9, 8, 9, 28, "p")
    # a pencil across the corner
    pen = thick(line_px(12, 27, 27, 12), 2)
    c.fill(pen, "j")
    c.dots(line_px(12, 28, 27, 13), "J")
    c.dots(line_px(11, 26, 26, 11), "k")
    c.dots(line_px(13, 29, 28, 14), "k")
    c.dots({(11, 28), (10, 29), (11, 29), (12, 29)}, "o")
    c.dots({(10, 30)}, "k")
    c.dots({(26, 10), (27, 10), (28, 11), (29, 12), (29, 13)}, "k")
    c.dots({(27, 11), (28, 12), (26, 11)}, "p")


@icon("calculator", 32)
def _(c):
    body = rrect(6, 2, 25, 29, 2)
    c.shadow(body, 1, 1)
    c.shape(body, "3", "w", "6", hi2="2", lo2="5")
    lcd = rect(9, 5, 22, 10)
    c.shape(lcd, "h", None, None, "k")
    c.fill(rect(10, 6, 21, 9), "h")
    c.line(10, 6, 21, 6, "g")
    for (x, d) in ((14, "H"), (17, "H"), (20, "H")):
        c.fill(rect(x, 7, x + 1, 9), d)
    for row in range(4):
        for col in range(4):
            x = 9 + col * 4
            y = 13 + row * 4
            face = "O" if col == 3 else ("2" if row < 3 else "2")
            k = rect(x, y, x + 2, y + 2)
            c.shape(k, face, "w" if face != "O" else "j", "6" if face != "O" else "e")


@icon("terminal", 32)
def _(c):
    win = rect(3, 4, 28, 27)
    c.shadow(win, 1, 1)
    c.shape(win, "2", "w", "6")
    c.fill(rect(4, 5, 27, 7), "3")
    c.line(4, 5, 27, 5, "w")
    c.line(4, 8, 27, 8, "k")
    c.fill(rect(5, 6, 7, 6), "6")
    scr = rect(4, 9, 27, 26)
    c.fill(scr, "K")
    c.fill(rect(4, 9, 27, 9), "k")
    # prompt
    c.dots({(7, 12), (8, 13), (9, 14), (8, 15), (7, 16)}, "g")
    c.dots({(8, 12), (9, 13), (10, 14), (9, 15), (8, 16)}, "G")
    c.fill(rect(12, 16, 17, 16), "g")
    c.fill(rect(7, 20, 13, 20), "G")
    c.fill(rect(15, 20, 18, 20), "G")
    c.fill(rect(7, 23, 10, 23), "G")
    c.line(3, 27, 28, 27, "k")


@icon("paint", 32)
def _(c):
    pal = ellipse(15, 17, 13, 10)
    hole = ellipse(19.5, 21.5, 2.2, 2.2)
    m = pal - hole
    c.shadow(m, 1, 1)
    c.shape(m, "x", "o", "X")
    for (x, y, col, dk) in ((8, 14, "R", "s"), (12, 10, "Y", "J"), (18, 10, "c", "B"), (23, 13, "g", "G"), (8, 20, "V", "i")):
        b = ellipse(x + 0.5, y + 0.5, 2.2, 2.0)
        c.shape(b, col, "w", dk, ink=dk)
    # brush
    c.fill(thick(line_px(17, 22, 28, 31), 2), "X")
    c.dots(line_px(16, 21, 27, 31), "k")
    bristle = poly([(13, 16), (17, 18), (19, 22), (15, 20)])
    c.fill(bristle, "R")
    c.dots({(13, 16), (14, 17), (17, 18), (18, 20), (19, 22)}, "k")


@icon("web", 32)
def _(c):
    g = ellipse(16, 16, 13, 13)
    c.shadow(g, 1, 1)
    c.shape(g, "c", "b", "B", hi2="b")
    land = (poly([(8, 7), (14, 6), (15, 10), (12, 13), (13, 17), (10, 20), (7, 15), (5, 11)])
            | poly([(18, 13), (24, 11), (27, 15), (25, 21), (21, 25), (19, 19)])
            | poly([(13, 23), (17, 22), (16, 27), (12, 26)])) & g
    c.fill(land, "g")
    edge = {(x, y) for (x, y) in land if any((x + dx, y + dy) not in land for dx, dy in ((1, 0), (0, 1)))}
    c.fill(edge, "G")
    # meridian and parallels
    for y in (9, 16, 23):
        c.dots({(x, y) for x in range(4, 29) if (x, y) in g and (x % 2 == 0)}, "L")
    c.dots({(x, y) for (x, y) in ellipse(16, 16, 5, 13) if (x, y) in g and abs(x + 0.5 - 16) > 4 and y % 2 == 0}, "L")
    c.shape(g, "c", None, None) if False else None
    edge_g = {(x, y) for (x, y) in g if any((x + dx, y + dy) not in g for dx, dy in N4)}
    c.fill(edge_g, "k")


@icon("clock", 32)
def _(c):
    # bells
    for cx in (8, 24):
        b = ellipse(cx, 6, 4, 3.5)
        c.shape(b, "R", "r", "s")
    c.fill(rect(15, 2, 16, 4), "k")
    legs = {(7, 27), (6, 28), (5, 29), (24, 27), (25, 28), (26, 29)}
    c.dots(legs, "k")
    body = ellipse(16, 16.5, 12, 12)
    c.shadow(body, 1, 1)
    c.shape(body, "R", "r", "s")
    face = ellipse(16, 16.5, 9, 9)
    c.shape(face, "w", None, "2", "K")
    for (x, y) in ((16, 9), (16, 24), (8, 16), (23, 16), (12, 10), (20, 10), (12, 23), (20, 23)):
        c.put(x, y, "7")
    c.line(16, 16, 16, 10, "k")
    c.line(15, 16, 15, 11, "k")
    c.line(16, 16, 20, 19, "k")
    c.line(16, 17, 20, 20, "k")
    c.put(16, 16, "R")


@icon("about", 32)
def _(c):
    b = ellipse(16, 15.5, 12.5, 12.5)
    c.shadow(b, 1, 1)
    c.shape(b, "l", "L", "M", hi2="L")
    c.fill(rect(14, 7, 17, 10), "w")
    c.fill(rect(14, 13, 17, 23), "w")
    c.fill(rect(12, 13, 13, 14), "w")
    c.fill(rect(12, 22, 19, 23), "w")
    c.line(18, 13, 18, 22, "m")
    c.line(14, 24, 19, 24, "m")
    c.line(18, 7, 18, 10, "m")


@icon("viewer", 32)
def _(c):
    ph = rect(3, 4, 24, 22)
    c.shadow(ph, 1, 1)
    c.shape(ph, "w", None, "2")
    c.fill(rect(5, 6, 22, 18), "b")
    c.fill(rect(5, 6, 22, 7), "L")
    c.fill(poly([(5, 15), (11, 10), (17, 16), (22, 13), (22, 19), (5, 19)]) & rect(5, 6, 22, 18), "G")
    c.box_ = None
    c.line(5, 19, 22, 19, "2")
    c.dots(set(), "k")
    edge = rect(4, 5, 23, 21) - rect(5, 6, 22, 20)
    # magnifier
    lens = ellipse(21, 20, 6, 6)
    c.shape(lens, "q", "w", "b", "k")
    ring = lens - ellipse(21, 20, 4.6, 4.6)
    c.fill(ring, "6")
    c.fill({(x, y) for (x, y) in ring if x + y < 40}, "3")
    edge_l = {(x, y) for (x, y) in lens if any((x + dx, y + dy) not in lens for dx, dy in N4)}
    c.fill(edge_l, "k")
    h = thick(line_px(25, 25, 29, 29), 2)
    c.fill(h, "z")
    c.dots(line_px(26, 25, 30, 29), "X")
    c.dots({(30, 30), (31, 31), (30, 31)}, "k")


@icon("search", 32)
def _(c):
    lens = ellipse(13, 13, 10, 10)
    c.shadow(lens, 1, 1)
    c.shape(lens, "q", "w", "b")
    ring = lens - ellipse(13, 13, 7.5, 7.5)
    c.fill(ring, "6")
    c.fill({(x, y) for (x, y) in ring if x + y < 24}, "2")
    c.fill({(x, y) for (x, y) in ring if x + y > 29}, "0")
    edge = {(x, y) for (x, y) in lens if any((x + dx, y + dy) not in lens for dx, dy in N4)}
    c.fill(edge, "k")
    inner = ellipse(13, 13, 7.5, 7.5)
    iedge = {(x, y) for (x, y) in inner if any((x + dx, y + dy) not in inner for dx, dy in N4)}
    c.fill(iedge, "K")
    c.dots({(9, 9), (10, 9), (9, 10), (11, 8)}, "w")
    h = poly([(20, 22), (22, 20), (30, 28), (28, 30)])
    c.shadow(h, 1, 1)
    c.shape(h, "X", "x", "z")


@icon("power", 32)
def _(c):
    b = ellipse(16, 16, 13, 13)
    c.shadow(b, 1, 1)
    c.shape(b, "2", "w", "6", hi2="1", lo2="3")
    ring = ellipse(16, 17, 8, 8) - ellipse(16, 17, 6, 6) - poly([(16, 17), (11, 6), (21, 6)])
    c.fill(ring, "0")
    c.fill(rect(15, 6, 16, 16), "0")
    c.dots({(15, 6), (16, 6)}, "K")


@icon("help", 32)
def _(c):
    bub = ellipse(16, 13, 13, 10.5) | poly([(9, 20), (14, 22), (7, 29)])
    c.shadow(bub, 1, 1)
    c.shape(bub, "w", None, "2")
    q = {(13, 6), (14, 6), (15, 6), (16, 6), (17, 6), (18, 6), (12, 7), (13, 7), (18, 7), (19, 7), (12, 8), (13, 8), (18, 8), (19, 8),
         (17, 9), (18, 9), (19, 9), (16, 10), (17, 10), (18, 10), (15, 11), (16, 11), (17, 11), (15, 12), (16, 12), (15, 13), (16, 13),
         (15, 16), (16, 16), (15, 17), (16, 17)}
    c.dots(q, "D")
    c.dots({(x + 1, y) for (x, y) in q if (x + 1, y) not in q}, "c")


@icon("user", 32)
def _(c):
    body = ellipse(16, 30, 12, 9) & rect(0, 0, 31, 29)
    c.shadow(body, 1, 1)
    c.shape(body, "c", "b", "B")
    c.fill(poly([(14, 21), (18, 21), (16, 25)]), "w")
    c.dots({(14, 21), (15, 22), (16, 23), (17, 22), (18, 21)}, "k")
    neck = rect(14, 17, 18, 21)
    c.shape(neck, "o", None, "x")
    head = ellipse(16, 11, 6.5, 7.5)
    c.shadow(head, 1, 1)
    c.shape(head, "o", "y", "x")
    hair = (ellipse(16, 8, 7, 5) - ellipse(16, 12, 6.5, 5)) & rect(0, 0, 31, 9)
    c.fill(hair, "X")
    c.fill({(x, y) for (x, y) in hair if y <= 4}, "z")
    hedge = {(x, y) for (x, y) in head if any((x + dx, y + dy) not in head for dx, dy in N4)}
    c.fill(hedge, "k")
    c.dots({(13, 11), (19, 11)}, "k")
    c.dots({(15, 15), (16, 15), (17, 15)}, "z")


@icon("app", 32)
def _(c):
    d = poly([(16, 1), (31, 16), (16, 31), (1, 16)])
    c.shadow(d, 1, 1)
    c.shape(d, "l", "L", "m", hi2="L", lo2="m")
    # a pencil across the diamond: "something that makes things"
    body = poly([(9, 21), (20, 10), (23, 13), (12, 24)])
    c.shape(body, "j", "Y", "J")
    c.shape(poly([(20, 10), (22, 8), (25, 11), (23, 13)]), "p", None, "r")
    tip = poly([(9, 21), (12, 24), (6, 27)])
    c.shape(tip, "o", None, None)
    c.dots({(6, 26), (7, 26), (6, 27)}, "k")


@icon("gallery", 32)
def _(c):
    for (x, y, col) in ((9, 3, "3"), (5, 8, "w")):
        ph = rect(x, y, x + 20, y + 17)
        c.shadow(ph, 1, 1)
        c.shape(ph, "w", None, "2")
        c.fill(rect(x + 2, y + 2, x + 18, y + 12), "b" if col == "w" else "6")
    x, y = 5, 8
    c.fill(rect(x + 2, y + 2, x + 18, y + 3), "L")
    c.fill(poly([(x + 2, y + 10), (x + 7, y + 6), (x + 11, y + 9), (x + 14, y + 7), (x + 18, y + 10), (x + 18, y + 12), (x + 2, y + 12)]), "g")
    c.fill(ellipse(x + 15, y + 4.5, 1.6, 1.6), "Y")
    c.line(x + 2, y + 15, x + 12, y + 15, "6")
    c.fill(rect(11, 5, 27, 6), "5")
    c.fill(poly([(11, 13), (16, 9), (21, 12), (27, 9), (27, 15), (11, 15)]) & rect(11, 5, 27, 15), "8")


@icon("blog", 32)
def _(c):
    page(c, 4, 3, 27, 28, ear=0)
    c.fill(rect(7, 6, 24, 9), "k")
    c.line(8, 7, 23, 7, "0")
    c.line(7, 11, 24, 11, "6")
    ph = rect(7, 13, 14, 20)
    c.shape(ph, "b", None, None, "0")
    c.fill(poly([(8, 19), (10, 16), (12, 18), (13, 17), (13, 19)]), "G")
    for y in (13, 15, 17, 19):
        c.line(16, y, 24, y, "6")
    for y in (22, 24, 26):
        c.line(7, y, 24 - (y % 3), y, "6")
    c.fill(rect(21, 3, 23, 5), "R")


@icon("resources", 32)
def _(c):
    books = (("R", "r", "s", 4, 9, 7), ("c", "b", "B", 9, 6, 6), ("g", "h", "G", 14, 8, 6), ("j", "y", "J", 19, 4, 5))
    for (f, h, l, x, top, w) in books:
        b = rect(x, top, x + w - 1, 27)
        c.shadow(b, 1, 0)
        c.shape(b, f, h, l)
        c.line(x + 1, top + 3, x + w - 2, top + 3, "w")
        c.line(x + 1, 23, x + w - 2, 23, l)
    lean = poly([(24, 9), (27, 8), (30, 27), (27, 28)])
    c.shape(lean, "V", "v", "i")
    shelf = rect(2, 28, 30, 30)
    c.shape(shelf, "x", "o", "X")


@icon("courses", 32)
def _(c):
    bk = poly([(4, 21), (16, 25), (28, 21), (28, 26), (16, 30), (4, 26)])
    c.shadow(bk, 1, 1)
    c.shape(bk, "R", "r", "s")
    c.fill(poly([(5, 22), (16, 26), (27, 22), (27, 24), (16, 28), (5, 24)]), "w")
    c.line(16, 26, 16, 29, "6")
    cap = poly([(16, 4), (31, 10), (16, 16), (1, 10)])
    c.shadow(cap, 0, 1)
    c.shape(cap, "=", "9", "K")
    skull = poly([(8, 13), (16, 16), (24, 13), (24, 18), (16, 21), (8, 18)])
    c.shape(skull, "=", "9", "K")
    c.line(16, 10, 27, 13, "j")
    c.fill(rect(27, 13, 28, 19), "j")
    c.dots({(27, 20), (28, 20), (26, 21), (29, 21)}, "J")
    c.put(16, 10, "j")


@icon("link", 32)
def _(c):
    def ring(cx, cy, a, b, ia, ib):
        def inside(x, y, A, B):
            u = ((x + .5 - cx) + (y + .5 - cy)) / 1.414
            v = ((x + .5 - cx) - (y + .5 - cy)) / 1.414
            return (u / A) ** 2 + (v / B) ** 2 <= 1
        return {(x, y) for x in range(32) for y in range(32) if inside(x, y, a, b) and not inside(x, y, ia, ib)}
    r1 = ring(11, 21, 6, 9, 2.4, 5.6)
    r2 = ring(21, 11, 6, 9, 2.4, 5.6)
    c.shadow(r1 | r2, 1, 1)
    c.shape(r1, "3", "w", "6")
    c.shape(r2, "b", "q", "B")
    # the first link passes over the second at its upper crossing
    over = {(x, y) for (x, y) in r1 if x + y <= 30 and x > 12}
    c.shape(r1, "3", "w", "6") if False else None
    for (x, y) in over:
        c.put(x, y, c.get(x, y))
    cross = {(x, y) for (x, y) in r1 if (x, y) in r2 and y < 19}
    edge1 = {(x, y) for (x, y) in r1 if any((x + dx, y + dy) not in r1 for dx, dy in N4)}
    for (x, y) in cross:
        c.put(x, y, "k" if (x, y) in edge1 else "3")


@icon("checklist", 32)
def _(c):
    board = rrect(4, 3, 27, 30, 1)
    c.shadow(board, 1, 1)
    c.shape(board, "X", "x", "z")
    paper = rect(7, 6, 24, 28)
    c.shape(paper, "w", None, "2")
    clip = rrect(11, 1, 20, 6, 1)
    c.shape(clip, "3", "w", "6")
    c.fill(rect(14, 2, 17, 3), "6")
    for i, y in enumerate((10, 16, 22)):
        bx = rect(9, y, 12, y + 3)
        c.shape(bx, "w", None, None, "0")
        c.line(14, y + 2, 22, y + 2, "6")
        if i < 2:
            c.dots({(9, y + 1), (10, y + 2), (11, y + 3), (12, y + 1), (13, y), (14, y - 1)}, "R")
            c.dots({(10, y + 1), (11, y + 2), (12, y + 2), (13, y + 1), (14, y)}, "s")


@icon("projects", 32)
def _(c):
    sheet = poly([(3, 5), (27, 5), (29, 27), (5, 27)])
    c.shadow(sheet, 1, 1)
    c.shape(sheet, "B", "c", "D")
    inner = poly([(5, 7), (26, 7), (27, 25), (7, 25)])
    for (x, y) in inner:
        if x % 4 == 0 or y % 4 == 0:
            c.put(x, y, "c")
    c.line(8, 22, 14, 11, "w")
    c.line(14, 11, 22, 15, "w")
    c.line(22, 15, 24, 22, "w")
    c.line(8, 22, 24, 22, "w")
    roll = rect(2, 27, 30, 30)
    c.shape(roll, "b", "q", "B")
    c.line(4, 28, 28, 28, "w")
    pen = thick(line_px(18, 11, 28, 1), 2)
    c.fill(pen, "j")
    c.dots(line_px(17, 11, 27, 1), "k")
    c.dots(line_px(19, 12, 29, 2), "k")
    c.dots({(17, 13), (16, 13), (17, 12)}, "o")
    c.put(15, 14, "k")


# ---- theme-only drawings (not in the shared vocabulary)

@icon("caution", 32)
def _(c):
    t = poly([(16, 1), (31, 29), (1, 29)])
    c.shadow(t, 1, 1)
    c.shape(t, "Y", "y", "j")
    c.fill(poly([(14, 10), (18, 10), (17, 21), (15, 21)]), "k")
    c.fill(rect(15, 23, 17, 25), "k")


@icon("note", 32)
def _(c):
    bub = rrect(2, 3, 29, 22, 3) | poly([(8, 22), (14, 22), (6, 29)])
    c.shadow(bub, 1, 1)
    c.shape(bub, "w", None, "2")
    c.fill(rect(14, 6, 17, 8), "D")
    c.fill(rect(14, 11, 17, 19), "D")
    c.fill(rect(12, 11, 13, 12), "D")
    c.fill(rect(12, 18, 19, 19), "D")


@icon("stop", 32)
def _(c):
    o = poly([(10, 1), (22, 1), (31, 10), (31, 22), (22, 31), (10, 31), (1, 22), (1, 10)])
    c.shadow(o, 1, 1)
    c.shape(o, "R", "r", "s", hi2="r")
    c.fill(poly([(14, 7), (18, 7), (17, 20), (15, 20)]), "w")
    c.fill(rect(15, 22, 17, 24), "w")


# ------------------------------------------------------------------ 16 px

@icon("computer", 16)
def _(c):
    mon = rrect(2, 1, 13, 10, 1)
    c.shape(mon, "2", "w", "5")
    c.fill(rect(4, 3, 11, 8), "D")
    c.fill(rect(4, 3, 11, 4), "B")
    c.line(4, 3, 11, 3, "k")
    c.line(4, 3, 4, 8, "k")
    c.put(12, 9, "g")
    c.shape(rect(6, 11, 9, 11), "3", None, None, "k")
    kb = rect(1, 12, 14, 14)
    c.shape(kb, "2", "w", "6")
    for x in range(3, 13, 2):
        c.put(x, 13, "7")


@icon("drive", 16)
def _(c):
    full = poly([(1, 6), (4, 3), (15, 3), (15, 9), (12, 12), (1, 12)])
    c.shape(full, "3", "w", "6")
    c.fill(poly([(2, 6), (4, 4), (14, 4), (12, 6)]), "1")
    c.line(2, 6, 12, 6, "k")
    c.line(12, 6, 14, 4, "k")
    c.line(12, 6, 12, 11, "k")
    c.fill(poly([(13, 6), (14, 5), (14, 9), (13, 10)]), "5")
    c.line(3, 9, 8, 9, "0")
    c.put(10, 9, "g")


@icon("folder", 16)
def _(c):
    back = poly([(1, 4), (2, 2), (6, 2), (8, 4), (15, 4), (15, 14), (1, 14)])
    c.shape(back, "l", "L", "m")
    c.line(2, 6, 13, 6, "L")
    c.line(2, 5, 13, 5, "m")


@icon("folder-open", 16)
def _(c):
    back = poly([(1, 4), (2, 2), (6, 2), (8, 4), (14, 4), (14, 14), (1, 14)])
    c.shape(back, "m", "l", "M")
    c.shape(rect(3, 5, 11, 10), "w", None, "2")
    front = poly([(1, 14), (3, 8), (16, 8), (14, 14)])
    c.shape(front, "l", "L", "m")


@icon("document", 16)
def _(c):
    page(c, 2, 0, 12, 14, ear=3, shadow=False)
    text_lines(c, 4, 10, [6, 8, 10, 12])


@icon("text", 16)
def _(c):
    page(c, 2, 0, 12, 14, ear=3, shadow=False)
    c.dots({(6, 4), (5, 5), (7, 5), (5, 6), (6, 6), (7, 6), (4, 7), (8, 7)}, "D")
    text_lines(c, 4, 10, [10, 12])


@icon("image", 16)
def _(c):
    page(c, 1, 0, 13, 14, ear=3, shadow=False)
    c.shape(rect(3, 4, 11, 12), "b", None, None, "k")
    c.fill(rect(4, 9, 10, 11), "g")
    c.fill(poly([(4, 9), (6, 7), (8, 9)]), "g")
    c.put(9, 6, "Y")


def can16(c, full=False):
    body = poly([(3, 5), (13, 5), (12, 15), (4, 15)])
    c.shape(body, "3", "w", "6")
    for x in (6, 8, 10):
        c.line(x, 7, x, 13, "7")
    if full:
        c.shape(poly([(4, 4), (7, 0), (9, 3), (6, 5)]), "w", None, "2")
        lid = poly([(2, 3), (14, 5), (14, 6), (2, 4)])
        c.shape(lid, "2", None, None)
    else:
        c.shape(rect(2, 3, 14, 5), "2", "w", "6")
        c.shape(rect(6, 1, 10, 3), "3", None, None)


@icon("trash-empty", 16)
def _(c):
    can16(c)


@icon("trash-full", 16)
def _(c):
    can16(c, True)


@icon("settings", 16)
def _(c):
    p = rrect(1, 2, 14, 14, 1)
    c.shape(p, "2", "w", "6")
    for (x, k) in ((4, 9), (8, 5), (11, 10)):
        c.line(x, 4, x, 12, "0")
        c.shape(rect(x - 1, k - 1, x + 1, k + 1), "l", None, None, "M")


@icon("notes", 16)
def _(c):
    c.shape(rect(2, 1, 13, 15), "y", None, "j")
    c.fill(rect(3, 2, 12, 3), "j")
    for y in (6, 8, 10, 12):
        c.line(3, y, 12, y, "b")
    c.dots(line_px(6, 13, 14, 5), "J")
    c.dots(line_px(5, 13, 13, 5), "k")
    c.put(5, 14, "k")


@icon("calculator", 16)
def _(c):
    b = rrect(3, 0, 12, 15, 1)
    c.shape(b, "3", "w", "6")
    c.shape(rect(5, 2, 10, 4), "h", None, None, "k")
    for r in range(3):
        for col in range(3):
            c.fill(rect(5 + col * 2, 7 + r * 3 - r, 5 + col * 2, 8 + r * 3 - r), "O" if col == 2 else "0")


@icon("terminal", 16)
def _(c):
    c.shape(rect(1, 2, 14, 14), "K", None, None, "k")
    c.fill(rect(2, 3, 13, 4), "3")
    c.line(2, 5, 13, 5, "k")
    c.dots({(3, 7), (4, 8), (3, 9)}, "g")
    c.line(6, 9, 9, 9, "g")
    c.line(3, 11, 6, 11, "G")


@icon("paint", 16)
def _(c):
    p = ellipse(8, 8.5, 7, 5.5) - ellipse(10.5, 11, 1.2, 1.2)
    c.shape(p, "x", "o", "X")
    c.dots({(4, 7), (5, 7)}, "R")
    c.dots({(6, 5), (7, 5)}, "Y")
    c.dots({(9, 5), (10, 5)}, "c")
    c.dots({(12, 7), (12, 8)}, "g")
    c.dots(line_px(9, 10, 15, 15), "z")
    c.dots({(8, 9), (9, 9), (8, 8)}, "R")


@icon("web", 16)
def _(c):
    g = ellipse(8, 8, 7, 7)
    c.shape(g, "c", "b", "B")
    land = (poly([(4, 3), (7, 3), (7, 6), (5, 9), (3, 7)]) | poly([(9, 7), (13, 6), (12, 11), (10, 12)])) & g
    c.fill(land, "g")
    edge = {(x, y) for (x, y) in g if any((x + dx, y + dy) not in g for dx, dy in N4)}
    c.fill(edge, "k")


@icon("clock", 16)
def _(c):
    c.fill(ellipse(4, 2.5, 2, 2), "R")
    c.fill(ellipse(12, 2.5, 2, 2), "R")
    b = ellipse(8, 8.5, 6.5, 6.5)
    c.shape(b, "R", "r", "s")
    f = ellipse(8, 8.5, 4.5, 4.5)
    c.shape(f, "w", None, None, "K")
    c.line(8, 8, 8, 5, "k")
    c.line(8, 8, 10, 9, "k")


@icon("about", 16)
def _(c):
    b = ellipse(8, 8, 7, 7)
    c.shape(b, "l", "L", "M")
    c.fill(rect(7, 3, 8, 4), "w")
    c.fill(rect(7, 6, 8, 11), "w")
    c.fill(rect(6, 11, 9, 11), "w")
    c.put(6, 6, "w")


@icon("viewer", 16)
def _(c):
    c.shape(rect(0, 1, 11, 11), "w", None, "2")
    c.fill(rect(2, 3, 9, 8), "b")
    c.fill(poly([(2, 8), (5, 5), (9, 8)]), "G")
    lens = ellipse(11, 11, 3.5, 3.5)
    c.shape(lens, "q", "w", "b")
    c.dots(line_px(13, 13, 15, 15), "z")


@icon("search", 16)
def _(c):
    lens = ellipse(6.5, 6.5, 5.5, 5.5)
    c.shape(lens, "q", "w", "b")
    inner = ellipse(6.5, 6.5, 3.8, 3.8)
    c.fill({(x, y) for (x, y) in lens - inner}, "6")
    edge = {(x, y) for (x, y) in lens if any((x + dx, y + dy) not in lens for dx, dy in N4)}
    c.fill(edge, "k")
    c.dots({(5, 4), (4, 5)}, "w")
    h = poly([(10, 11), (11, 10), (16, 15), (15, 16)])
    c.shape(h, "X", None, None, "z")


@icon("power", 16)
def _(c):
    b = ellipse(8, 8, 7, 7)
    c.shape(b, "2", "w", "6")
    ring = ellipse(8, 8.5, 4.5, 4.5) - ellipse(8, 8.5, 3, 3) - poly([(8, 8), (5, 2), (11, 2)])
    c.fill(ring, "0")
    c.fill(rect(7, 3, 8, 8), "0")


@icon("help", 16)
def _(c):
    b = ellipse(8, 7, 7, 6) | poly([(4, 11), (7, 12), (3, 15)])
    c.shape(b, "w", None, "2")
    c.dots({(6, 3), (7, 3), (8, 3), (9, 3), (5, 4), (10, 4), (9, 5), (10, 5), (8, 6), (7, 7), (8, 7), (7, 9), (8, 9)}, "D")


@icon("user", 16)
def _(c):
    body = ellipse(8, 15.5, 6.5, 5) & rect(0, 0, 15, 15)
    c.shape(body, "c", "b", "B")
    head = ellipse(8, 6, 3.5, 4)
    c.shape(head, "o", "y", "x")
    c.fill({(x, y) for (x, y) in head if y <= 3}, "X")
    edge = {(x, y) for (x, y) in head if any((x + dx, y + dy) not in head for dx, dy in N4)}
    c.fill(edge, "k")


@icon("app", 16)
def _(c):
    d = poly([(8, 0), (16, 8), (8, 16), (0, 8)])
    c.shape(d, "l", "L", "m")
    c.fill(thick(line_px(5, 9, 9, 5), 2), "j")
    c.dots(line_px(4, 9, 9, 4), "k")
    c.dots(line_px(6, 11, 11, 6), "k")
    c.dots({(4, 11), (3, 12)}, "k")


@icon("gallery", 16)
def _(c):
    c.shape(rect(4, 1, 15, 10), "w", None, "2")
    c.fill(rect(5, 2, 14, 8), "6")
    c.shape(rect(1, 4, 12, 14), "w", None, "2")
    c.fill(rect(2, 5, 11, 11), "b")
    c.fill(poly([(2, 10), (5, 7), (8, 9), (11, 7), (11, 11), (2, 11)]), "g")


@icon("blog", 16)
def _(c):
    c.shape(rect(1, 1, 14, 14), "w", None, "2")
    c.fill(rect(3, 3, 12, 4), "k")
    c.shape(rect(3, 6, 6, 9), "b", None, None, "0")
    for y in (6, 8, 10, 12):
        c.line(8, y, 12, y, "6")
    c.line(3, 12, 6, 12, "6")


@icon("resources", 16)
def _(c):
    for (f, l, x, top, w) in (("R", "s", 1, 4, 3), ("c", "B", 4, 2, 3), ("g", "G", 7, 3, 3), ("j", "J", 10, 1, 3)):
        c.shape(rect(x, top, x + w - 1, 13), f, None, l)
    c.shape(poly([(13, 4), (14, 4), (16, 13), (14, 13)]), "V", None, "i")
    c.shape(rect(0, 14, 15, 15), "x", None, None, "X")


@icon("courses", 16)
def _(c):
    c.shape(poly([(2, 10), (8, 12), (14, 10), (14, 13), (8, 15), (2, 13)]), "R", "r", "s")
    c.fill(poly([(3, 11), (8, 13), (13, 11), (13, 12), (8, 14), (3, 12)]), "w")
    cap = poly([(8, 1), (16, 5), (8, 9), (0, 5)])
    c.shape(cap, "=", "9", "K")
    c.line(8, 5, 13, 7, "j")
    c.line(13, 7, 13, 10, "j")


@icon("link", 16)
def _(c):
    def ring(cx, cy, a, b, ia, ib):
        def inside(x, y, A, B):
            u = ((x + .5 - cx) + (y + .5 - cy)) / 1.414
            v = ((x + .5 - cx) - (y + .5 - cy)) / 1.414
            return (u / A) ** 2 + (v / B) ** 2 <= 1
        return {(x, y) for x in range(16) for y in range(16) if inside(x, y, a, b) and not inside(x, y, ia, ib)}
    r1 = ring(5.5, 10.5, 3.2, 5, 1.0, 2.8)
    r2 = ring(10.5, 5.5, 3.2, 5, 1.0, 2.8)
    c.shape(r1, "3", None, "6")
    c.shape(r2, "b", None, "B")
    e1 = {(x, y) for (x, y) in r1 if any((x + dx, y + dy) not in r1 for dx, dy in N4)}
    for (x, y) in r1 & r2:
        if y < 9:
            c.put(x, y, "k" if (x, y) in e1 else "3")


@icon("checklist", 16)
def _(c):
    c.shape(rrect(2, 1, 13, 15, 1), "X", None, "z")
    c.shape(rect(4, 3, 11, 14), "w", None, "2")
    c.shape(rect(6, 0, 9, 2), "3", None, None)
    for y in (5, 9):
        c.dots({(5, y), (6, y + 1), (7, y), (8, y - 1)}, "R")
        c.line(9, y + 1, 10, y + 1, "6")
    c.line(5, 12, 10, 12, "6")


@icon("projects", 16)
def _(c):
    c.shape(rect(1, 2, 14, 13), "B", "c", "D")
    for (x, y) in rect(2, 3, 13, 12):
        if x % 3 == 0 or y % 3 == 0:
            c.put(x, y, "c")
    c.line(3, 11, 7, 5, "w")
    c.line(7, 5, 12, 11, "w")
    c.line(3, 11, 12, 11, "w")
    c.shape(rect(0, 13, 15, 15), "b", None, None, "B")


@icon("caution", 16)
def _(c):
    t = poly([(8, 0), (16, 15), (0, 15)])
    c.shape(t, "Y", "y", "j")
    c.fill(rect(7, 5, 8, 10), "k")
    c.fill(rect(7, 12, 8, 13), "k")


@icon("note", 16)
def _(c):
    b = rrect(1, 1, 14, 11, 2) | poly([(4, 11), (7, 11), (3, 15)])
    c.shape(b, "w", None, "2")
    c.fill(rect(7, 3, 8, 3), "D")
    c.fill(rect(7, 5, 8, 9), "D")


@icon("stop", 16)
def _(c):
    o = poly([(5, 0), (11, 0), (16, 5), (16, 11), (11, 16), (5, 16), (0, 11), (0, 5)])
    c.shape(o, "R", "r", "s")
    c.fill(rect(7, 3, 8, 9), "w")
    c.fill(rect(7, 11, 8, 12), "w")


# ---- the system menu's glyph (16 only): a lavender four-point star with a small sparkle, ours

@icon("sys", 16)
def _(c):
    s = poly([(7.5, 0), (10, 5), (15, 7.5), (10, 10), (7.5, 15), (5, 10), (0, 7.5), (5, 5)])
    c.shape(s, "l", "L", "M")
    c.dots({(7, 6), (8, 6), (6, 7), (7, 7), (8, 7), (9, 7), (7, 8), (8, 8)}, "w")
    c.dots({(13, 1), (13, 3), (12, 2), (14, 2)}, "M")
    c.put(13, 2, "l")


# ---- Control Strip module glyphs (16 only)

@icon("gauge", 16)
def _(c):
    d = ellipse(8, 9, 7.5, 7) & rect(0, 0, 15, 12)
    c.shape(d, "w", None, "2")
    for (x, y, col) in ((3, 8, "g"), (5, 5, "g"), (8, 4, "j"), (11, 5, "O"), (13, 8, "R")):
        c.put(x, y, col)
    c.line(8, 10, 11, 6, "k")
    c.dots({(7, 10), (8, 10), (9, 10), (8, 11)}, "K")
    c.line(0, 12, 15, 12, "k")


@icon("appearance", 16)
def _(c):
    w = rect(1, 2, 14, 13)
    c.shape(w, "2", "w", "6")
    c.fill(rect(2, 3, 13, 5), "3")
    for x in range(4, 12, 1):
        c.put(x, 4 if x % 2 else 3, "8")
    c.fill(rect(3, 7, 6, 11), "l")
    c.fill(rect(7, 7, 9, 11), "j")
    c.fill(rect(10, 7, 12, 11), "t")


# ------------------------------------------------------------------ output

ORDER = ["computer", "drive", "folder", "folder-open", "document", "text", "image", "trash-empty", "trash-full",
         "settings", "notes", "calculator", "terminal", "paint", "web", "clock", "about", "viewer", "search",
         "power", "help", "user", "app", "gallery", "blog", "resources", "courses", "link", "checklist", "projects",
         "caution", "note", "stop", "sys", "gauge", "appearance"]

HEADER = """; retro icon sources: original colour pixel art in the Mac OS 9 manner for the os retro theme (no vendor
; artwork). Drawn by tools/draw-icons.py (edit there, or by hand here; the kit reads this file).
; Each icon: '= <name> <size>' then <size> rows, one character per pixel from the kit's PALETTE (icon-kit.tsx):
; '.' transparent, '~' soft shadow, 'k' black ... 'w' white, digits the grey ramp (1 #EEE .. 0 #555), letters colours.
; Every name of the shared vocabulary has a 32 px and a 16 px drawing, except 'files' (the file manager is called
; "Disk" here and uses 'drive'). Theme-only: caution, note, stop (alerts), sys (the system menu), gauge, appearance
; (Control Strip modules).
"""


def main():
    out = [HEADER]
    for name in ORDER:
        for size in (32, 16):
            c = ICONS.get((name, size))
            if not c:
                continue
            out.append(f"= {name} {size}")
            out.extend(c.rows())
            out.append("")
    with open(OUT, "w", newline="\n") as f:
        f.write("\n".join(out))
    if len(sys.argv) > 1:
        preview(sys.argv[1])


def preview(path):
    from PIL import Image
    z = 4
    names = [n for n in ORDER]
    cols = 6
    cell = 32 * z + 16 * z + 24
    rows = (len(names) + cols - 1) // cols
    bgs = [(255, 255, 255), (102, 102, 204), (221, 221, 221)]
    img = Image.new("RGB", (cols * cell, rows * (32 * z + 12) * 1 + 8), (221, 221, 221))
    for i, name in enumerate(names):
        x0 = (i % cols) * cell + 6
        y0 = (i // cols) * (32 * z + 12) + 6
        bg = bgs[i % 3]
        for size, dx in ((32, 0), (16, 32 * z + 8)):
            c = ICONS.get((name, size))
            if not c:
                continue
            for y, row in enumerate(c.rows()):
                for x, ch in enumerate(row):
                    col = PALETTE.get(ch)
                    if ch == ".":
                        rgb = bg
                    elif isinstance(col, tuple):
                        a = col[3] / 255
                        rgb = tuple(int(bg[j] * (1 - a)) for j in range(3))
                    else:
                        rgb = tuple(int(col[j:j + 2], 16) for j in (0, 2, 4))
                    for yy in range(z):
                        for xx in range(z):
                            img.putpixel((x0 + dx + x * z + xx, y0 + y * z + yy), rgb)
    img.save(path)


if __name__ == "__main__":
    main()
