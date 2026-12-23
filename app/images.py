
"""Find the most relevant image for a tutor answer."""

import json
import os
import re

from app import config as C, llm


def load_images():
    """Load image metadata and check that image files exist."""

    with open("data/images.json", encoding="utf-8") as f:
        items = json.load(f)

    found = []

    for item in items:
        path = os.path.join("static/images", item["filename"])

        if os.path.exists(path):
            found.append(item)
        else:
            print("WARNING: missing image:", item["filename"])

    return found


def build_index(items):
    """Create embeddings for image descriptions."""

    texts = []

    for item in items:
        words = ", ".join(item["keywords"])
        text = f"{item['title']}. {words}. {item['description']}"
        texts.append(text)

    return llm.embed(texts)


def pick_image(question, result, items, vectors):
    """Return one relevant image, or None if confidence is low."""

    if not result["grounded"] or not items:
        return None

    queries = llm.embed(
        [question, result["answer"][:500]],
        is_query=True
    )

    scores = (
        0.6 * (vectors @ queries[0])
        + 0.4 * (vectors @ queries[1])
    )

    text = (question + " " + result["answer"]).lower()

    for i, item in enumerate(items):
        for keyword in item["keywords"]:
            if re.search(r"\b" + re.escape(keyword) + r"\b", text):
                scores[i] += 0.03

    best = int(scores.argmax())

    if scores[best] < C.IMG_MIN_SIM:
        return None

    item = items[best]

    return {
        **item,
        "url": "/static/images/" + item["filename"],
        "score": round(float(scores[best]), 3)
    }
