"""Draw retro's chrome bitmaps (Platinum: title-bar boxes, scroll arrows, grow box, check box, radio
button, pop-up arrows, tab caps, menu marks) as SVG data URIs, into theme.css between the markers
'/* chrome:begin */' and '/* chrome:end */' (custom properties on :root[data-theme="retro"]).

Usage: python3 -I draw-chrome.py

Measured values: docs/research/retro.md §5. Every drawing is a pixel grid, one character per pixel,
colours from the legend below; the SVG is one rectangle run per pixel run, crisp at any whole zoom.
Accent-coloured parts (scroll thumb, slider thumb, barber pole, disclosure triangle) are drawn at run
time from the variation (state.ts), not here.
"""
import os
import re

HERE = os.path.dirname(os.path.abspath(__file__))
CSS = os.environ.get("RX_CSS") or os.path.join(HERE, "..", "theme.css")

COL = {
    "k": "#000", "K": "#222", "=": "#444", "0": "#555", "9": "#666", "8": "#777", "7": "#888", "6": "#999",
    "5": "#aaa", "4": "#bbb", "3": "#ccc", "2": "#ddd", "1": "#eee", "w": "#fff",
}


def runs(rows, ch):
    """Rectangles for one colour: horizontal runs merged downwards while the same run continues."""
    d = []
    open_ = {}
    for y in range(len(rows) + 1):
        row = rows[y] if y < len(rows) else ""
        nxt = {}
        x = 0
        while x < len(row):
            if row[x] != ch:
                x += 1
                continue
            s = x
            while x < len(row) and row[x] == ch:
                x += 1
            nxt[(s, x)] = open_.get((s, x), y)
        for (s, e), y0 in open_.items():
            if nxt.get((s, e)) != y0:
                d.append(f"M{s} {y0}h{e - s}v{y - y0}H{s}z")
        open_ = nxt
    return "".join(d)


def svg(rows):
    h = len(rows)
    w = max(len(r) for r in rows)
    chars = []
    for r in rows:
        for ch in r:
            if ch != "." and ch not in chars:
                chars.append(ch)
    paths = "".join(f"<path fill='{COL[ch]}' d='{runs(rows, ch)}'/>" for ch in chars)
    s = f"<svg xmlns='http://www.w3.org/2000/svg' width='{w}' height='{h}' shape-rendering='crispEdges'>{paths}</svg>"
    return 'url("data:image/svg+xml,' + s.replace("<", "%3C").replace(">", "%3E").replace("#", "%23") + '")'


def grid(w, h, ch="."):
    return [[ch] * w for _ in range(h)]


def rows(g):
    return ["".join(r) for r in g]


# ------------------------------------------------------------------ title-bar boxes (13 x 13, §5.4)

def tbox(kind="close", pressed=False):
    g = grid(13, 13, "3")
    for i in range(13):
        g[0][i] = "7"
        g[i][0] = "7"
        g[12][i] = "w"
        g[i][12] = "w"
    g[0][12] = g[12][0] = "3"
    for i in range(1, 12):
        g[1][i] = g[11][i] = g[i][1] = g[i][11] = "K"
    hi, lo = ("0", "4") if pressed else ("3", "7")
    for i in range(2, 11):
        g[2][i] = hi
        g[i][2] = hi
        g[10][i] = lo
        g[i][10] = lo
    g[2][10] = g[10][2] = "6" if pressed else "3"
    if not pressed:
        g[2][2] = "w"
    ramp = ["=", "0", "9", "8", "7", "6", "5"] if pressed else ["6", "5", "4", "3", "2", "1", "w"]
    for y in range(3, 10):
        for x in range(3, 10):
            g[y][x] = ramp[round(((x - 3) + (y - 3)) / 2)]
    if kind == "zoom":
        for i in range(1, 8):
            g[i][7] = "K"
            g[7][i] = "K"
    if kind == "collapse":
        for x in range(2, 11):
            g[5][x] = "K"
            g[7][x] = "K"
    return rows(g)


# ------------------------------------------------------------------ scroll bar (15 px: black line + 14, §5.5)

def tri(n, direction):
    """A filled triangle n rows deep (widths 1, 3, 5 ...) as a set of (x, y) from (0, 0) at its bounding box."""
    pts = set()
    for i in range(n):
        for j in range(-i, i + 1):
            if direction == "up":
                pts.add((n - 1 + j, i))
            elif direction == "down":
                pts.add((n - 1 + j, n - 1 - i))
            elif direction == "left":
                pts.add((i, n - 1 + j))
            elif direction == "right":
                pts.add((n - 1 - i, n - 1 + j))
    return pts


def arrow_button(direction, state="normal"):
    """15 x 15: the black line on the bar's outer side and the separator line toward the track are drawn here."""
    g = grid(15, 15, "2")
    face, hi, lo, ink = {
        "normal": ("2", "w", "4", "k"),
        "pressed": ("7", "0", "6", "k"),
        "off": ("1", "1", "1", "7"),
    }[state]
    for y in range(15):
        for x in range(15):
            g[y][x] = face
    vertical = direction in ("up", "down")
    # interior box: x0..x1, y0..y1
    if vertical:
        x0, x1 = 1, 14
        y0, y1 = (0, 13) if direction == "up" else (1, 14)
    else:
        y0, y1 = 1, 14
        x0, x1 = (0, 13) if direction == "left" else (1, 14)
    for x in range(x0, x1 + 1):
        g[y0][x] = hi
        g[y1][x] = lo
    for y in range(y0, y1 + 1):
        g[y][x0] = hi
        g[y][x1] = lo
    # outer line and separator
    if vertical:
        for y in range(15):
            g[y][0] = "k"
        sep = 14 if direction == "up" else 0
        for x in range(15):
            g[sep][x] = "k"
    else:
        for x in range(15):
            g[0][x] = "k"
        sep = 14 if direction == "left" else 0
        for y in range(15):
            g[y][sep] = "k"
    t = tri(4, direction)
    if vertical:
        ox, oy = 4, (5 if direction == "up" else 6)
    else:
        ox, oy = (5 if direction == "left" else 6), 4
    for (x, y) in t:
        g[oy + y][ox + x] = ink
    return rows(g)


def grow_box(active=True):
    """16 x 16 in the window's bottom-right corner: black lines top and left, three diagonal ridges."""
    g = grid(16, 16, "2" if active else "1")
    for i in range(16):
        g[0][i] = "k"
        g[i][0] = "k"
    if active:
        for i in range(1, 16):
            g[1][i] = "w"
            g[i][1] = "w"
            g[15][i] = "4"
            g[i][15] = "4"
        for c in (16, 19, 22):
            for x in range(3, 14):
                y = c - x
                if 3 <= y <= 13:
                    g[y][x] = "w"
                if 3 <= c + 1 - x <= 13 and x >= 4:
                    g[c + 1 - x][x] = "8"
    return rows(g)


# ------------------------------------------------------------------ check box, radio (§5.7)

CHECK = [(3, 7), (4, 7), (3, 8), (4, 8), (5, 8), (4, 9), (5, 9), (5, 10), (6, 10), (6, 9), (6, 11),
         (7, 9), (7, 10), (7, 8), (8, 8), (8, 7), (9, 7), (9, 6), (10, 6), (10, 5), (11, 5), (11, 4), (12, 4),
         (12, 3), (13, 3), (13, 2), (14, 2), (14, 1)]


def checkbox(state="off", pressed=False, disabled=False):
    """15 wide x 14 tall: the 12 x 12 box at (0, 2), room for the mark to break out at the top right."""
    g = grid(15, 14)
    out = "7" if disabled else "k"
    face = "6" if pressed else ("1" if disabled else "2")
    hi, lo = ("8", "4") if pressed else (("1", "1") if disabled else ("w", "7"))
    for y in range(2, 14):
        for x in range(0, 12):
            g[y][x] = face
    for i in range(12):
        g[2][i] = g[13][i] = out
        g[2 + i][0] = g[2 + i][11] = out
    for i in range(1, 11):
        g[3][i] = hi
        g[2 + i][1] = hi
        g[12][i] = lo
        g[2 + i][10] = lo
    g[3][10] = g[12][1] = face
    mark = "7" if disabled else "k"
    if state == "on":
        for (x, y) in CHECK:
            g[y][x] = mark
    elif state == "mixed":
        for y in (7, 8):
            for x in range(3, 9):
                g[y][x] = mark
    return rows(g)


def radio(on=False, pressed=False, disabled=False):
    shape = ["....kkkk....", "..kk....kk..", ".k........k.", ".k........k.", "k..........k", "k..........k",
             "k..........k", "k..........k", ".k........k.", ".k........k.", "..kk....kk..", "....kkkk...."]
    g = [list(r) for r in shape]
    out = "7" if disabled else "k"
    ramp = (["8", "8", "7", "7", "6", "6", "5", "5", "4", "4"] if pressed else
            ["1", "1", "1", "1", "1", "1", "2", "2", "2", "2"] if disabled else
            ["w", "w", "1", "1", "2", "2", "3", "5", "6", "7"])
    for y in range(12):
        inside = [x for x in range(12) if shape[y][x] == "k"]
        if len(inside) < 2:
            continue
        a, b = min(inside), max(inside)
        for x in range(a + 1, b):
            # distance from the top-left light
            d = (x + y - 2) / 18
            g[y][x] = ramp[max(0, min(9, int(d * 10)))]
    for y in range(12):
        for x in range(12):
            if shape[y][x] == "k":
                g[y][x] = out
    if on:
        dot = "7" if disabled else "k"
        for (x, y) in [(x, y) for x in range(3, 9) for y in range(3, 9) if not ((x in (3, 8)) and (y in (3, 8)))]:
            g[y][x] = dot
    return rows(g)


# ------------------------------------------------------------------ pop-up arrows segment, menu marks

def popup_segment(state="normal"):
    """The pop-up button's right end, 18 x 18 inside the outline: its own bevel and the up/down arrows."""
    face, hi, lo, lo2, ink = {
        "normal": ("2", "w", "5", "8", "k"),
        "pressed": ("8", "0", "6", "5", "w"),
        "off": ("1", "w", "2", "3", "7"),
    }[state]
    g = grid(18, 18, face)
    for x in range(18):
        g[0][x] = hi
        g[17][x] = lo2
        g[16][x] = lo
    for y in range(18):
        g[y][0] = hi
        g[y][17] = lo2
        g[y][16] = lo
    g[17][0] = lo2
    g[0][17] = face
    for (x, y) in tri(4, "up"):
        g[3 + y][5 + x] = ink
    for (x, y) in tri(4, "down"):
        g[9 + y][5 + x] = ink
    return rows(g)


def submenu_arrow(ink="k"):
    g = grid(5, 9)
    for (x, y) in tri(5, "right"):
        if x < 5:
            g[y][x] = ink
    return rows(g)


def check_mark(ink="k"):
    """The menu's check mark (11 x 10)."""
    g = grid(11, 10)
    pts = [(1, 4), (2, 4), (1, 5), (2, 5), (3, 5), (2, 6), (3, 6), (4, 6), (3, 7), (4, 7), (4, 8), (5, 8), (5, 7),
           (6, 6), (6, 7), (7, 5), (7, 6), (8, 4), (8, 5), (9, 2), (9, 3), (9, 4), (10, 1), (10, 2), (8, 3), (10, 0), (11, 0)]
    for (x, y) in pts:
        if x < 11:
            g[y][x] = ink
    return rows(g)


# ------------------------------------------------------------------ tabs (sliding doors, §5.7)

def tab_caps(front=True):
    """Left cap, middle column and right cap of a tab, 23 rows (the last row overlaps the pane's top line)."""
    H = 23
    W = 10
    fill = "1" if front else "3"
    edge_lo = "7" if front else "6"

    def left_x(y):
        # slanted side: one pixel in for every three rows; the top two rows round the corner
        if y == 0:
            return 9
        if y == 1:
            return 8 - 1
        return max(0, 8 - (y + 1) // 3)

    L = grid(W, H)
    R = grid(W, H)
    for y in range(H):
        xo = left_x(y)
        if y == 22:
            # bottom row: the pane line under a back tab, the tab's own fill under the front one
            for x in range(W):
                L[y][x] = fill if (front and x > xo) else "k"
                R[y][W - 1 - x] = fill if (front and x > xo) else "k"
            if front:
                L[y][xo] = "k"
                R[y][W - 1 - xo] = "k"
                L[y][xo + 1] = "w"
            continue
        for x in range(W):
            if x < xo:
                continue
            if y == 0:
                c = "k"
            elif x == xo:
                c = "k"
            elif x == xo + 1 or y == 1:
                c = "w"
            else:
                c = fill
            L[y][x] = c
            # mirror for the right cap: highlight becomes shade
            rc = c
            if c == "w" and x == xo + 1 and y > 1:
                rc = edge_lo
            R[y][W - 1 - x] = rc
        if y == 0:
            L[y][xo] = "K"
            R[y][W - 1 - xo] = "K"
            for x in range(xo):
                L[y][x] = "."
                R[y][W - 1 - x] = "."
    M = [["k"], ["w"]] + [[fill] for _ in range(20)] + [[fill if front else "k"]]
    return rows(L), rows(M), rows(R)


def main():
    out = {}
    for k in ("close", "zoom", "collapse"):
        out[f"--rx-box-{k}"] = svg(tbox(k))
        out[f"--rx-box-{k}-down"] = svg(tbox(k, True))
    for d in ("up", "down", "left", "right"):
        out[f"--rx-sb-{d}"] = svg(arrow_button(d))
        out[f"--rx-sb-{d}-down"] = svg(arrow_button(d, "pressed"))
        out[f"--rx-sb-{d}-off"] = svg(arrow_button(d, "off"))
    out["--rx-grow"] = svg(grow_box())
    out["--rx-grow-off"] = svg(grow_box(False))
    out["--rx-check"] = svg(checkbox())
    out["--rx-check-on"] = svg(checkbox("on"))
    out["--rx-check-mixed"] = svg(checkbox("mixed"))
    out["--rx-check-down"] = svg(checkbox(pressed=True))
    out["--rx-check-on-down"] = svg(checkbox("on", pressed=True))
    out["--rx-check-off"] = svg(checkbox(disabled=True))
    out["--rx-check-on-off"] = svg(checkbox("on", disabled=True))
    out["--rx-radio"] = svg(radio())
    out["--rx-radio-on"] = svg(radio(True))
    out["--rx-radio-down"] = svg(radio(pressed=True))
    out["--rx-radio-on-down"] = svg(radio(True, pressed=True))
    out["--rx-radio-off"] = svg(radio(disabled=True))
    out["--rx-radio-on-off"] = svg(radio(True, disabled=True))
    out["--rx-popup"] = svg(popup_segment())
    out["--rx-popup-down"] = svg(popup_segment("pressed"))
    out["--rx-popup-off"] = svg(popup_segment("off"))
    out["--rx-sub"] = svg(submenu_arrow())
    out["--rx-sub-on"] = svg(submenu_arrow("w"))
    out["--rx-tick"] = svg(check_mark())
    out["--rx-tick-on"] = svg(check_mark("w"))
    for front in (True, False):
        l, m, r = tab_caps(front)
        n = "front" if front else "back"
        out[f"--rx-tab-{n}-l"] = svg(l)
        out[f"--rx-tab-{n}-m"] = svg(m)
        out[f"--rx-tab-{n}-r"] = svg(r)
    block = "/* chrome:begin (tools/draw-chrome.py) */\n:root[data-theme=\"retro\"] {\n" + "".join(f"  {k}: {v};\n" for k, v in out.items()) + "}\n/* chrome:end */"
    css = open(CSS).read() if os.path.exists(CSS) else ""
    if "/* chrome:begin" in css:
        css = re.sub(r"/\* chrome:begin.*?/\* chrome:end \*/", lambda m: block, css, flags=re.S)
    else:
        css = css + "\n" + block + "\n"
    with open(CSS, "w", newline="\n") as f:
        f.write(css)
    # also print the grids for a quick look
    for name, g in (("close", tbox("close")), ("zoom", tbox("zoom")), ("collapse", tbox("collapse")), ("up", arrow_button("up")),
                    ("grow", grow_box()), ("check-on", checkbox("on")), ("radio-on", radio(True)), ("popup", popup_segment()),
                    ("tabL", tab_caps()[0]), ("tabR", tab_caps()[2])):
        print(name)
        print("\n".join(g))


if __name__ == "__main__":
    main()
