#!/usr/bin/env python3
"""Cut the Chinese headline font down to the characters the headlines use.

Run again after changing any Chinese heading in index.html:
    pip install fonttools brotli
    python3 tools/fonts.py NotoSansSC[wght].ttf
The full font is at https://github.com/google/fonts/tree/main/ofl/notosanssc (SIL Open Font Licence).
"""
import pathlib, sys
from html.parser import HTMLParser
from fontTools import subset
from fontTools.ttLib import TTFont

ROOT = pathlib.Path(__file__).resolve().parent.parent
VOID = {'br', 'img', 'input', 'meta', 'link', 'source', 'path'}

class Headings(HTMLParser):
    def __init__(self): super().__init__(); self.depth, self.text = 0, ''
    def handle_starttag(self, tag, attrs):
        if tag in VOID: return
        if self.depth or 'd' in (dict(attrs).get('class') or '').split(): self.depth += 1
    def handle_endtag(self, tag):
        if self.depth and tag not in VOID: self.depth -= 1
    def handle_data(self, data):
        if self.depth: self.text += data

h = Headings(); h.feed((ROOT / 'index.html').read_text(encoding='utf-8'))
chars = sorted({c for c in h.text if ord(c) > 0x2E7F})
o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['kern', 'palt', 'halt']; o.notdef_outline = True
f = TTFont(sys.argv[1]); s = subset.Subsetter(o); s.populate(text=''.join(chars)); s.subset(f)
out = ROOT / 'assets/fonts/noto-display.woff2'; f.flavor = 'woff2'; f.save(out)
print(len(chars), 'characters,', out.stat().st_size // 1024, 'KB:', ''.join(chars))
