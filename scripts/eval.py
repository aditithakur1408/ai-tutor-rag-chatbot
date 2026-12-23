"""Usage: python -m scripts.eval Sound.pdf"""
import json
import sys
from app import chunker, extract, images, llm, rag

chunks = chunker.chunk_pages(extract.extract_pages(sys.argv[1]))
vectors = rag.embed_chunks(chunks)
items = images.load_images()
index = images.build_index(items)
with open("tests/golden.json") as f:
    golden = json.load(f)

answers_ok = 0
images_ok = 0
inside = []
outside = []
for case in golden:
    q = case["q"]
    score = float((vectors @ llm.embed(["search_query: " + q])[0]).max())
    if case["refuse"]:
        outside.append(score)
    else:
        inside.append(score)
    result = rag.answer(q, chunks, vectors)
    image = images.pick_image(q, result, items, index)
    image_id = image["id"] if image else None
    answers_ok += result["grounded"] != case["refuse"]
    images_ok += image_id == case["image"]
    print(f"{score:.2f} grounded={result['grounded']} image={image_id} | {q}")

print(f"chunks: {len(chunks)}")
print(f"answer gating: {answers_ok}/{len(golden)}, image: {images_ok}/{len(golden)}")
print(f"lowest in-scope: {min(inside):.2f}, highest out-of-scope: {max(outside):.2f}")
