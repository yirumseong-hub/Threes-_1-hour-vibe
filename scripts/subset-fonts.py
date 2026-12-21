# 폰트 서브셋: 상용 한글 2350자(KS X 1001) + 게임 소스의 모든 문자 + 기본 라틴/기호
# 사용: python3 scripts/subset-fonts.py <원본 폴더>   (Galmuri: https://github.com/quiple/galmuri, OFL)
import sys, glob, re
from fontTools import subset
from fontTools.ttLib import TTFont

src = sys.argv[1]
ks = set()
for hi in range(0xB0, 0xC9):
    for lo in range(0xA1, 0xFF):
        try: ks.add(bytes([hi, lo]).decode('euc-kr'))
        except UnicodeDecodeError: pass
used = set()
for f in glob.glob('src/**/*.ts', recursive=True):
    used |= set(open(f, encoding='utf-8').read())
base = set(chr(c) for c in range(0x20, 0x7f)) | set('·×…←→↑↓♪✕♠♥♦♣★☆✦♛■□▶◀●○⌂↻✎─━│┃')

jobs = [
    ('Galmuri11-Bold.ttf', 'Galmuri11B.woff2', ks | used | base),
    ('Galmuri11-Condensed.ttf', 'Galmuri11C.woff2', base | set('0123456789')),
    ('GalmuriMono11.ttf', 'GalmuriMono.woff2', ks | used | base),
]
for inp, out, chars in jobs:
    font = TTFont(f'{src}/{inp}')
    opts = subset.Options(); opts.flavor = 'woff2'; opts.layout_features = ['*']
    s = subset.Subsetter(opts); s.populate(text=''.join(chars)); s.subset(font)
    font.flavor = 'woff2'; font.save(f'public/fonts/{out}')
    print(out)
