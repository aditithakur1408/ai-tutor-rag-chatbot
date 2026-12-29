"""Make short exact-recall questions without sending source material to a model."""
import random
import re
from collections import Counter

STOP = set("""about after again also always another before being between both cannot
could describes during each every first following given great having here however
including into itself just large many more most must never often only other over
page pages please policy questions same section should since some such than that
their them then there these they this those through under until using very what
when where which while will with within would your from have been were does
into example below above chapter shall unless""".split())
WORD = re.compile(r"\b[A-Za-z]{4,24}\b")


def make_quiz(passages):
    sentences = {}
    frequency = Counter()
    for text, ref in passages:
        for sentence in re.split(r"(?<=[.!?])\s+", text.strip()):
            if not 35 <= len(sentence) <= 210 or not sentence.endswith((".", "!", "?")):
                continue
            if sentence in sentences or "http" in sentence or len(sentence.split()) < 6:
                continue
            words = [w.lower() for w in WORD.findall(sentence) if w.lower() not in STOP]
            if words:
                frequency.update(words)
                sentences[sentence] = (ref, words)
    pool = list(sentences)
    random.shuffle(pool)
    results, used = [], set()
    for sentence in pool:
        ref, words = sentences[sentence]
        candidates = [w for w in words if words.count(w) == 1 and w not in used]
        if not candidates:
            continue
        answer = max(candidates, key=lambda w: (min(frequency[w], 4), len(w)))
        others = [w for w in frequency if w not in words and w.rstrip("s") != answer.rstrip("s")]
        if len(others) < 2:
            continue
        choices = [answer, *random.sample(others, 2)]
        random.shuffle(choices)
        results.append(dict(prompt=re.sub(r"\b" + answer + r"\b", "____", sentence, flags=re.I),
                            answer=answer, options=choices, explanation=sentence, ref=ref))
        used.add(answer)
        if len(results) == 5:
            break
    return results
