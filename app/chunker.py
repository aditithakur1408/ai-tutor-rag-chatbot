import re

SENTENCE_END = re.compile(r"(?<=[.!?])\s+(?=[A-Z0-9(])")
HEADING = re.compile(r"^(\d{1,2}\.\d(\.\d)?)\s+[A-Za-z].{2,80}$")


def count_words(items):
    return sum(len(text.split()) for text, page in items)


def chunk_pages(pages, target=140, overlap=30):
    chunks = []
    buffer = []  # list of (sentence, page)
    section = "Introduction"
    fresh = 0  # sentences not yet saved in any chunk

    def save():
        if fresh == 0:
            return
        chunks.append({
            "id": f"c{len(chunks):03d}",
            "text": " ".join(text for text, page in buffer),
            "pages": sorted(set(page for text, page in buffer)),
            "section": section,
        })

    def add(paragraph, page):
        nonlocal buffer, fresh
        for sentence in SENTENCE_END.split(paragraph):
            words = sentence.split()
            for start in range(0, len(words), target):
                buffer.append((" ".join(words[start:start + target]), page))
                fresh += 1
                if count_words(buffer) >= target:
                    save()
                    tail = []
                    while buffer and count_words(tail) < overlap:
                        tail.insert(0, buffer.pop())
                    # do not carry a huge sentence forward
                    if count_words(tail) > target // 2:
                        tail = []
                    buffer = tail
                    fresh = 0

    for page in pages:
        lines = []
        for line in page["text"].split("\n"):
            if HEADING.match(line):
                add(" ".join(lines), page["page"])
                lines = []
                save()
                buffer = []
                fresh = 0
                section = line
            else:
                lines.append(line)
        add(" ".join(lines), page["page"])
    save()
    return chunks
