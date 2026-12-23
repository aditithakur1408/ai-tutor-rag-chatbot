import json
import os
import numpy as np
from app import config


def folder(topic_id):
    if not topic_id.isalnum():  # blocks ../../ tricks
        raise ValueError("Invalid topicId")
    return os.path.join(config.DATA_DIR, topic_id)


def save(topic_id, chunks, vectors):
    path = folder(topic_id)
    os.makedirs(path, exist_ok=True)
    with open(os.path.join(path, "chunks.json"), "w", encoding="utf-8") as f:
        json.dump(chunks, f)
    np.save(os.path.join(path, "vectors.npy"), vectors)


def load(topic_id):
    path = folder(topic_id)
    if not os.path.exists(os.path.join(path, "vectors.npy")):
        return None
    with open(os.path.join(path, "chunks.json"), encoding="utf-8") as f:
        chunks = json.load(f)
    return chunks, np.load(os.path.join(path, "vectors.npy"))
