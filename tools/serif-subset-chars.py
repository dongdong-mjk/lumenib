# 명조 줄인 글꼴(fonts/noto-serif-kr) 다시 만들기 (12/8): 성경 데이터가 바뀌면 돌려요
#   python3 tools/serif-subset-chars.py . chars.txt
#   pyftsubset NotoSerifKR-Regular.otf --text-file=chars.txt --flavor=woff2 --layout-features="*" --output-file=fonts/noto-serif-kr/NotoSerifKR-Lumenib.woff2
#   (원본: github.com/notofonts/noto-cjk Serif/SubsetOTF/KR/NotoSerifKR-Regular.otf · pip install fonttools brotli)
import json, glob, sys
root = sys.argv[1]
chars = set()
for f in glob.glob(root + '/data/bible/*/*.json'):
    chars |= set(open(f, encoding='utf-8').read())
# KS X 1001 한글 2,350자
for hi in range(0xB0, 0xC9):
    for lo in range(0xA1, 0xFF):
        try: chars |= set(bytes([hi, lo]).decode('euc-kr'))
        except Exception: pass
chars |= set(chr(c) for c in range(0x20, 0x7F))       # 영문·숫자·기호
chars |= set(chr(c) for c in range(0xA0, 0x100))      # 라틴-1
chars |= set('‘’“”–—…·•‧「」『』〈〉《》【】〔〕※○●△▲□■☆★→←↑↓ㆍ')
chars |= set(chr(c) for c in range(0x3131, 0x318F))   # 한글 자모
chars |= set('명조고딕')
chars = {c for c in chars if ord(c) >= 0x20}
hangul = sum(1 for c in chars if 0xAC00 <= ord(c) <= 0xD7A3)
print(len(chars), 'hangul', hangul, 'cjk', sum(1 for c in chars if 0x4E00 <= ord(c) <= 0x9FFF), file=sys.stderr)
open(sys.argv[2], 'w', encoding='utf-8').write(''.join(sorted(chars)))
