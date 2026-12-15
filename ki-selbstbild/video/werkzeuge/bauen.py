"""Baut video.html aus ../../wachstum-animiert.html plus Video-Stil und Video-Code."""
import os, sys
hier = os.path.dirname(os.path.abspath(__file__))
work = sys.argv[1] if len(sys.argv) > 1 else '/tmp/fluss-video'
os.makedirs(work, exist_ok=True)
s = open(os.path.join(hier, '..', '..', 'wachstum-animiert.html'), encoding='utf-8').read()
css = open(os.path.join(hier, 'video_style.css'), encoding='utf-8').read()
pt = open(os.path.join(hier, 'video_patch.js'), encoding='utf-8').read()
for a, b in [('draw();renderAt(0,true);ui();requestAnimationFrame(frame);', 'draw();renderAt(0,true);ui();'),
             ('H=Math.round(Math.min(700,Math.max(560,W*.45)));', 'H=640;'),
             ('</style>', css + '</style>'),
             ('\n}\n</script>', '\n' + pt + '\n}\n</script>')]:
    assert s.count(a) == 1, a
    s = s.replace(a, b)
open(os.path.join(work, 'video.html'), 'w', encoding='utf-8').write(s)
print(os.path.join(work, 'video.html'))
