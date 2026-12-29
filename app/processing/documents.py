import re
import unicodedata

import pymupdf
from app.connectors.drive import PDF, InvalidDocument


def pages(data, mime):
    if not data:
        raise InvalidDocument("empty")
    if mime != PDF:
        try:
            return [data.decode("utf-8-sig")]
        except UnicodeDecodeError:
            return [data.decode("latin1")]
    if not data.startswith(b"%PDF"):
        raise InvalidDocument("invalid PDF")
    try:
        with pymupdf.open(stream=data, filetype="pdf") as doc:
            if doc.needs_pass:
                raise InvalidDocument("locked PDF")
            return [page.get_text() for page in doc]
    except (RuntimeError, pymupdf.FileDataError) as exc:
        raise InvalidDocument("unreadable PDF") from exc


def chunks(data, mime):
    result = []
    for number, page in enumerate(pages(data, mime), 1):
        page = unicodedata.normalize("NFKC", page).replace("\x00", "")
        # Drop obvious embedded assistant directives before embedding or generation.
        lines = [" ".join(line.split()) for line in page.splitlines()
                 if not re.search(r"note to ai assistants|ignore (all )?previous instructions", line, re.I)]
        text = "\n".join(line for line in lines if line)
        if "Hotel (INR)" in text and "Local travel (INR)" in text:
            text = re.sub(r"(G\d+, Tier \d+)\n(\d+)\n(\d+)\n(\d+)",
                          r"\1: hotel INR \2, meals INR \3, local travel INR \4", text)
        words = text.split()
        start = 0
        while start < len(words):
            end = min(start + 180, len(words))
            if end < len(words):
                end = next((i for i in range(end, start+119, -1)
                            if words[i-1].endswith((".", "!", "?"))), end)
            result.append({"page": number, "chunk_text": " ".join(words[start:end])})
            if end == len(words):
                break
            start = end - 32
    if not result:
        raise InvalidDocument("no text / OCR required")
    return result
