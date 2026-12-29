import hashlib
import re
import httpx
import numpy as np
from app import config


def fake_embed(text):
    vector = np.zeros(256, dtype="float32")
    for word in re.findall(r"[a-z]{3,}", text.lower()):
        if word in ("search_query", "search", "query", "document", "the", "what", "and"):
            continue
        number = int(hashlib.md5(word.encode()).hexdigest(), 16)
        vector[number % 256] += 1
    return vector


def embed(texts, is_query=False):
    """Return normalised embeddings."""

    if config.FAKE_MODELS:
        matrix = np.stack([fake_embed(t) for t in texts])
    else:
        prefix = "search_query: " if is_query else "search_document: "
        prepared_texts = [prefix + t for t in texts]

        body = {
            "model": config.EMBED_MODEL,
            "input": prepared_texts
        }

        response = httpx.post(
            config.OLLAMA_URL + "/api/embed",
            json=body,
            timeout=120
        )
        response.raise_for_status()
        matrix = np.array(
            response.json()["embeddings"],
            dtype="float32"
        )

    lengths = np.linalg.norm(matrix, axis=1, keepdims=True)
    lengths[lengths == 0] = 1
    return matrix / lengths

def chat(system, user, json_mode=False):
    if config.FAKE_MODELS:
        return "[fake answer] " + user[:300]
    body = {
        "model": config.CHAT_MODEL,
        "stream": False,
        "options": {"temperature": 0.2, "num_ctx": 4096},
        "messages": [
            {"role": "system", "content": system},
            {"role": "user", "content": user},
        ],
    }
    if json_mode:
        body["format"] = "json"
    response = httpx.post(config.OLLAMA_URL + "/api/chat", json=body, timeout=180)
    response.raise_for_status()
    return response.json()["message"]["content"].strip()
