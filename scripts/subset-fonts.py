# 한글 폰트(Jua) 서브셋: KS X 1001 상용 한글 2350자 + 게임 내 문자열 + 기본 라틴
# 사용: python3 scripts/subset-fonts.py <jua-korean.woff2> <jua-latin.woff2>
import sys, glob, re, io
from fontTools import subset
from fontTools.ttLib import TTFont
from fontTools.merge import Merger

chars = set()
for hi in range(0xB0, 0xC9):
    for lo in range(0xA1, 0xFF):
        try: chars.add(bytes([hi, lo]).decode('euc-kr'))
        except UnicodeDecodeError: pass
for f in glob.glob('src/**/*.ts', recursive=True):
    chars |= set(re.findall(r'[\uac00-\ud7a3\u3131-\u318e]', open(f, encoding='utf-8').read()))
chars |= set(chr(c) for c in range(0x20, 0x7f))
chars |= set('·×…←→♪✕!?')
text = ''.join(sorted(chars))

out = []
for src in sys.argv[1:]:
    opts = subset.Options(); opts.flavor = None; opts.layout_features = ['*']
    font = TTFont(src)
    s = subset.Subsetter(opts); s.populate(text=text); s.subset(font)
    p = f'/tmp/_sub_{len(out)}.ttf'; font.flavor = None; font.save(p); out.append(p)
merged = Merger().merge(out)
merged.flavor = 'woff2'
merged.save('public/fonts/Jua.woff2')
print('glyph chars', len(text))
