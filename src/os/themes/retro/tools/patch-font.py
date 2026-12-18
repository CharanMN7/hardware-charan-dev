"""Add original 1-bit glyphs to the retro UI font (fonts/retro-ui.woff).

Usage: python3 -I patch-font.py   (fontTools 4.x; paths are relative to this file)

The UI font comes from samples/retro/fonts/retro-ui.woff (built by samples/retro/tools/build-fonts.py:
a renamed Latin-1 subset of Chicago Kare, MIT, with our ⌘ ◆ ▸). The apps also show a few marks that
font lacks (shortcut modifiers, arrows, calculator symbols); without them those characters fall back
to an antialiased system face. The glyphs below are our own drawings on the font's 16-unit pixel grid
(cap height 9, x-height 7, 1 px horizontal and 2 px diagonal strokes like the font). Idempotent.
"""
import os
from fontTools.ttLib import TTFont
from fontTools.pens.ttGlyphPen import TTGlyphPen

HERE = os.path.dirname(os.path.abspath(__file__))
FONT = os.path.join(HERE, "..", "fonts", "retro-ui.woff")

# codepoint: (glyph name, advance in px, baseline offset in px, rows top to bottom, '#' = ink)
GLYPHS = {
    0x2039: ("uni2039", 6, 2, ["..##", ".##.", "##..", ".##.", "..##"]),
    0x203A: ("uni203A", 6, 2, ["##..", ".##.", "..##", ".##.", "##.."]),
    0x2212: ("uni2212", 7, 4, ["#####"]),
    0x2190: ("uni2190", 11, 1, ["...##....", "..##.....", ".##......", "#########", ".##......", "..##.....", "...##...."]),
    0x2192: ("uni2192", 11, 1, ["....##...", ".....##..", "......##.", "#########", "......##.", ".....##..", "....##..."]),
    0x2191: ("uni2191", 9, 0, ["...#...", "..###..", ".#####.", "##.#.##", "#..#..#", "...#...", "...#...", "...#...", "...#..."]),
    0x2193: ("uni2193", 9, 0, ["...#...", "...#...", "...#...", "...#...", "#..#..#", "##.#.##", ".#####.", "..###..", "...#..."]),
    0x21E7: ("uni21E7", 11, 0, ["....#....", "...#.#...", "..#...#..", ".#.....#.", "###...###", "..#...#..", "..#...#..", "..#...#..", "..#####.."]),
    0x2325: ("uni2325", 11, 1, ["###..####", "...#.....", "...#.....", "....#....", "....#....", ".....#...", ".....####"]),
    0x232B: ("uni232B", 13, 0, ["...########", "..#.......#", ".#..#...#.#", "#....#.#..#", "#.....#...#", "#....#.#..#", ".#..#...#.#", "..#.......#", "...########"]),
    0x25B2: ("uni25B2", 11, 1, ["....#....", "...###...", "..#####..", ".#######.", "#########"]),
    0x25BC: ("uni25BC", 11, 1, ["#########", ".#######.", "..#####..", "...###...", "....#...."]),
    0x221A: ("uni221A", 11, 0, [".....####", ".....#...", ".....#...", "....#....", "....#....", "#...#....", "##.#.....", ".#.#.....", "..##.....", "..#......"]),
    # The source font maps these Latin-1 codepoints to unrelated glyphs (quote marks, a gray block):
    0x00B9: ("rx.onesuperior", 4, 5, [".#", "##", ".#", ".#", ".#"]),
    0x00B2: ("rx.twosuperior", 6, 5, ["###.", "...#", ".##.", "#...", "####"]),
    0x00B3: ("rx.threesuperior", 6, 5, ["###.", "...#", ".##.", "...#", "###."]),
    0x00B8: ("rx.cedilla", 5, -3, [".#.", "..#", "##."]),
}


def main():
    font = TTFont(FONT)
    unit = font["head"].unitsPerEm // 16
    glyf, hmtx = font["glyf"], font["hmtx"]
    order = font.getGlyphOrder()
    for cp, (name, adv, base, rows) in GLYPHS.items():
        pen = TTGlyphPen(None)
        h = len(rows)
        for r, row in enumerate(rows):
            y0 = (base + h - 1 - r) * unit
            x = 0
            while x < len(row):
                if row[x] != "#":
                    x += 1
                    continue
                s = x
                while x < len(row) and row[x] == "#":
                    x += 1
                pen.moveTo((s * unit, y0))
                pen.lineTo((s * unit, y0 + unit))
                pen.lineTo((x * unit, y0 + unit))
                pen.lineTo((x * unit, y0))
                pen.closePath()
        g = pen.glyph()
        g.recalcBounds(glyf)
        if name not in order:
            order.append(name)
        glyf[name] = g
        hmtx[name] = (adv * unit, g.xMin)
        for t in font["cmap"].tables:
            if t.isUnicode():
                t.cmap[cp] = name
    font.setGlyphOrder(order)
    if "post" in font and font["post"].formatType == 2.0:
        font["post"].extraNames = []
        font["post"].mapping = {}
    assert 0xF8FF not in font.getBestCmap(), "U+F8FF must not ship"
    font.save(FONT)
    print(f"{os.path.basename(FONT)}: {os.path.getsize(FONT)} B, {len(font.getBestCmap())} codepoints")


if __name__ == "__main__":
    main()
