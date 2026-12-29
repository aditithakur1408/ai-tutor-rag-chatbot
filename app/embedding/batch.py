from app import llm

BATCH_SIZE = 24


def embed(rows):
    vectors = llm.embed([row["chunk_text"] for row in rows])
    for row, vector in zip(rows, vectors, strict=True):
        row["embedding"] = vector.tolist()
