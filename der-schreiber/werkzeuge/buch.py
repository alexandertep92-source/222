#!/usr/bin/env python3
"""Setzt "Die erste Nacht" aus der Markdown-Datei als Buch-HTML (Titelseite und Textteil getrennt).

Aufruf:
  python3 buch.py <fonts-ordner> <geschichte.md> <ausgabe-ordner> [schriftgroesse_pt]

Erzeugt <ausgabe-ordner>/titel.html und <ausgabe-ordner>/text.html.
render_pdf.js macht daraus PDFs, die buch.py --merge zu einem Buch zusammenfügt.

Schriften (SIL Open Font License, Latin-Teilmenge von Google Fonts, als woff2 im fonts-ordner):
  ebgaramond.woff2, ebgaramond-italic.woff2 (EB Garamond), cinzel.woff2 (Cinzel)
"""
import base64
import html
import re
import sys
from pathlib import Path

TRIM_W, TRIM_H = "148mm", "210mm"  # DIN A5


def font_css(fonts: Path) -> str:
    def b64(n):
        return base64.b64encode((fonts / n).read_bytes()).decode()
    return f"""
@font-face {{ font-family: 'EBG'; font-style: normal; font-weight: 400 800;
  src: url(data:font/woff2;base64,{b64('ebgaramond.woff2')}) format('woff2'); }}
@font-face {{ font-family: 'EBG'; font-style: italic; font-weight: 400 800;
  src: url(data:font/woff2;base64,{b64('ebgaramond-italic.woff2')}) format('woff2'); }}
@font-face {{ font-family: 'Cinzel'; font-weight: 400 900;
  src: url(data:font/woff2;base64,{b64('cinzel.woff2')}) format('woff2'); }}
"""


def inline(text: str) -> str:
    t = html.escape(text, quote=False)
    t = t.replace("\\*", "&#42;")
    t = re.sub(r"\*\*(.+?)\*\*", r"<b>\1</b>", t)
    t = re.sub(r"\*(.+?)\*", r"<i>\1</i>", t)
    return t


def body_html(md: str) -> tuple[str, str]:
    lines = md.split("\n")
    title_parts, out = [], []
    i = 0
    in_title = True
    in_interlude = False
    first_para = True
    para: list[str] = []
    heads: list[int] = []  # Positionen der Kapitelüberschriften in out

    def flush_para():
        nonlocal para, first_para
        if para:
            txt = " ".join(para).strip()
            cls = ' class="first"' if first_para else ""
            target = title_parts if in_title else out
            target.append(f"<p{cls}>{inline(txt)}</p>")
            first_para = False
            para = []

    while i < len(lines):
        ln = lines[i].rstrip()
        if ln.startswith("# "):
            title_parts.append(f'<h1>{inline(ln[2:])}</h1>')
        elif ln.startswith("### ") and in_title:
            title_parts.append(f'<div class="subtitle">{inline(ln[4:])}</div>')
        elif ln.startswith("## "):
            flush_para()
            if in_interlude:
                out.append("</section>")
                in_interlude = False
            in_title = False
            name = ln[3:]
            heads.append(len(out))
            if " · " in name:
                num, ttl = name.split(" · ", 1)
                out.append(f'<h2><span class="num">{inline(num)}</span>{inline(ttl)}</h2>')
            else:
                out.append(f'<h2><span class="num">&#160;</span>{inline(name)}</h2>')
            first_para = True
        elif ln.startswith("### "):
            flush_para()
            out.append(f'<section class="interlude"><h3>{inline(ln[4:])}</h3>')
            in_interlude = True
            first_para = True
        elif ln.strip() == "---":
            flush_para()
            if in_interlude:
                out.append("</section>")
                in_interlude = False
        elif ln.strip() == "\\* \\* \\*":
            flush_para()
            out.append('<div class="scene">*&#8195;*&#8195;*</div>')
            first_para = True
        elif ln.startswith(">"):
            flush_para()
            block = []
            while i < len(lines) and lines[i].startswith(">"):
                block.append(lines[i][1:].strip())
                i += 1
            i -= 1
            if any(b.endswith("\\") for b in block):  # Vers
                vs = "<br>".join(inline(b.rstrip("\\").rstrip()) for b in block if b)
                (title_parts if in_title else out).append(f'<div class="verse">{vs}</div>')
            else:
                paras = [inline(b) for b in block if b]
                cls = "epigraph" if in_title else "quote"
                (title_parts if in_title else out).append(
                    f'<div class="{cls}">' + "".join(f"<p>{p}</p>" for p in paras) + "</div>")
            first_para = True
        elif ln.strip() == "*Ende*":
            flush_para()
            out.append('<div class="ende">Ende</div>')
        elif ln.strip() == "":
            flush_para()
        else:
            para.append(ln.strip())
        i += 1
    flush_para()
    if in_interlude:
        out.append("</section>")
    # Überschrift mit dem ersten Absatz zusammenhalten, damit sie nie allein unten auf einer Seite steht.
    # Ist der erste Absatz nur ein kurzer Satz ("Alles stand still."), kommt der zweite dazu.
    for h in reversed(heads):
        end = h + 1
        if end < len(out) and out[end].startswith("<p"):
            end += 1
            if len(out[end - 1]) < 120 and end < len(out) and out[end].startswith("<p") and len(out[end]) < 500:
                end += 1
        out[h:end] = ['<div class="opener">' + "".join(out[h:end]) + "</div>"]
    return "\n".join(title_parts), "\n".join(out)


BASE_CSS = """
@page { size: %(w)s %(h)s; margin: 16mm 14mm 18mm 14mm; }
html { font-family: 'EBG', serif; font-size: %(pt)spt; line-height: 1.32; color: #1b1714;
       font-variant-numeric: oldstyle-nums; font-kerning: normal; }
body { margin: 0; }
p { margin: 0; text-align: justify; hyphens: auto; -webkit-hyphens: auto; text-indent: 1.1em;
    orphans: 2; widows: 2; }
p.first { text-indent: 0; }
h2 { font-family: 'Cinzel', serif; font-weight: 500; font-size: 1.25em; letter-spacing: 0.12em;
     text-align: center; margin: 2.2em 0 1.3em; break-before: auto; break-after: avoid; }
.opener { break-inside: avoid; }
h2 .num { display: block; font-size: 0.72em; letter-spacing: 0.3em; color: #9a6b2f; margin-bottom: 0.5em; }
section.interlude { margin: 1.6em 0.6em 1.4em; padding: 0.8em 0 0.4em; border-top: 0.4pt solid #b89a6a;
     border-bottom: 0.4pt solid #b89a6a; break-inside: avoid; }
section.interlude h3 { font-family: 'Cinzel', serif; font-weight: 500; font-size: 0.72em; letter-spacing: 0.22em;
     text-align: center; color: #9a6b2f; margin: 0 0 0.9em; text-transform: uppercase; }
section.interlude p { font-style: italic; text-indent: 0; margin-bottom: 0.45em; text-align: left; hyphens: manual; }
section.interlude p i { font-style: normal; }
.scene { text-align: center; color: #9a6b2f; margin: 0.9em 0; letter-spacing: 0.2em; break-after: avoid; }
.verse { margin: 0.8em 0 0.8em 2.2em; font-style: italic; line-height: 1.42; break-inside: avoid; }
.verse i { font-style: italic; }
.quote { margin: 1em 1.6em; text-align: center; font-style: italic; break-inside: avoid; }
.quote p { text-align: center; text-indent: 0; }
.quote i { font-style: italic; }
.ende { text-align: center; font-family: 'Cinzel', serif; letter-spacing: 0.3em; margin-top: 2.2em; font-size: 0.9em; color: #9a6b2f; }
b { font-weight: 600; }
"""

TITLE_CSS = """
@page { size: %(w)s %(h)s; margin: 0; }
html, body { margin: 0; height: 100%%; }
body { font-family: 'EBG', serif; color: #1b1714; display: flex; flex-direction: column; align-items: center;
       justify-content: center; height: %(h)s; text-align: center; }
h1 { font-family: 'Cinzel', serif; font-weight: 500; font-size: 26pt; letter-spacing: 0.14em; margin: 0 0 0.4em; }
.subtitle { font-style: italic; font-size: 13pt; color: #5a4632; }
.orn { margin: 2.2em 0; color: #9a6b2f; font-size: 11pt; letter-spacing: 0.5em; }
.epigraph { width: 72%%; font-size: 10.5pt; line-height: 1.45; font-style: italic; color: #3b3028; }
.epigraph p { margin: 0 0 0.3em; }
.epigraph p i { font-style: italic; }
"""


def page(css: str, fonts: Path, inner: str) -> str:
    return (f'<!DOCTYPE html><html lang="de"><head><meta charset="utf-8"><style>{font_css(fonts)}{css}</style>'
            f'</head><body>{inner}</body></html>')


def build(fonts: Path, md_path: Path, outdir: Path, pt: str):
    md = md_path.read_text(encoding="utf-8")
    title_html, text_html = body_html(md)
    # Titelseite: Titel, Untertitel, Ornament, Motto
    t = title_html
    t = t.replace('<div class="epigraph">', '<div class="orn">◆</div><div class="epigraph">', 1)
    vals = {"w": TRIM_W, "h": TRIM_H, "pt": pt}
    outdir.mkdir(parents=True, exist_ok=True)
    (outdir / "titel.html").write_text(page(TITLE_CSS % vals, fonts, t), encoding="utf-8")
    (outdir / "text.html").write_text(page(BASE_CSS % vals, fonts, text_html), encoding="utf-8")


def merge(title_pdf: Path, text_pdf: Path, out_pdf: Path):
    from pypdf import PdfReader, PdfWriter
    w = PdfWriter()
    for p in PdfReader(str(title_pdf)).pages:
        w.add_page(p)
    w.add_blank_page()  # Rückseite der Titelseite, wie im gedruckten Buch
    for p in PdfReader(str(text_pdf)).pages:
        w.add_page(p)
    w.add_metadata({"/Title": "Die erste Nacht – Eine Geschichte vom Schreiber", "/Author": "Claude"})
    with open(out_pdf, "wb") as fh:
        w.write(fh)


if __name__ == "__main__":
    if sys.argv[1] == "--merge":
        merge(Path(sys.argv[2]), Path(sys.argv[3]), Path(sys.argv[4]))
    else:
        build(Path(sys.argv[1]), Path(sys.argv[2]), Path(sys.argv[3]), sys.argv[4] if len(sys.argv) > 4 else "10.8")
