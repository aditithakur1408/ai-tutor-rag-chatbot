import re
import pymupdf

NOISE = re.compile(r"^(Reprint \d{4}-\d{2}|SCIENCE|SOUND|OUND|\d{1,3})$", re.I)


def clean(text):
    """Drop headers, page numbers and repeated (overprinted) lines."""
    lines = []
    for line in text.splitlines():
        line = line.strip()
        if not line or NOISE.match(line):
            continue
        if lines and line == lines[-1]:
            continue
        lines.append(line)
    return "\n".join(lines)


def extract_pages(path):
    try:
        doc = pymupdf.open(path)
        pages = []
        for number, page in enumerate(doc, start=1):
            middle = page.rect.width / 2
            left = []
            right = []
            for block in page.get_text("blocks"):
                if block[6] != 0:  # not a text block
                    continue
                if block[0] < middle - 20:
                    left.append(block)
                else:
                    right.append(block)
            left.sort(key=lambda b: (b[1], b[0]))
            right.sort(key=lambda b: (b[1], b[0]))
            text = clean("\n".join(b[4] for b in left + right))
            if text:
                pages.append({"page": number, "text": text})
    except Exception as error:
        raise ValueError(f"Could not read this PDF: {error}")
    if sum(len(p["text"]) for p in pages) < 200:
        raise ValueError("No extractable text (scanned PDF?). OCR is not supported.")
    return pages
