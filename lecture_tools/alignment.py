"""Reconcile two time-aligned CTC readings. Never invent replacement text."""
from dataclasses import dataclass, replace
from difflib import SequenceMatcher
from functools import lru_cache
import re

from wordfreq import get_frequency_dict


@dataclass(frozen=True)
class Word:
    text: str
    start: float
    end: float
    review: bool = False

    @property
    def key(self):
        return self.text.lower().strip(".,?!:;").replace("’", "'")


def words(tokens, times, origin, start, end):
    """Both subword models and character models use spaces to delimit words."""
    group = []
    onset = last = 0.

    def flush():
        text = re.sub(r"([.!?]),|,(?=[.!?])", r"\1", "".join(group))
        text = re.sub(r"(?<=\w)[.,](?=\w)", "", text)
        middle = (onset + last) / 2
        if start <= middle < end and any(ch.isalnum() for ch in text):
            return [Word(text, max(onset, start), min(end, last + .09))]
        return []

    output = []
    for token, time in zip(tokens, times, strict=True):
        if token.startswith(" "):
            output.extend(flush())
            group.clear()
        if not token.strip():
            continue
        if not group:
            onset = origin + time
        group.append(token.strip())
        if token.strip(".,?!:; "):
            last = origin + time
    return output + flush()


@lru_cache(maxsize=1)
def lexicon():
    return get_frequency_dict("uk")


def reliable(word):
    return word.key in lexicon() or word.key.isdecimal()


def quality(span):
    """How much speech is accounted for by well-formed words?"""
    return sum((1 if reliable(word) else -1.25) * len(word.key) for word in span)


def choose(primary, alternate):
    if not alternate:
        return primary
    if not primary:
        return alternate
    # The character decoder sometimes drops a clause. Compare spans, not just
    # the average confidence of the few words that survived.
    length = sum(len(w.key) for w in primary)
    size = sum(len(w.key) for w in alternate)
    coverage = size / max(1, length)
    use_alt = quality(alternate) > quality(primary)
    if .75 <= coverage <= 1.3 and all(map(reliable, alternate)):
        use_alt = True
        if len(alternate) == len(primary) == 1 and reliable(primary[0]):
            a, b = primary[0].key, alternate[0].key
            # Only use frequency to break ties between similar readings.
            if len(a) >= 5 and SequenceMatcher(None, a, b).ratio() >= .7:
                if lexicon().get(a, 0) > 10 * lexicon().get(b, 0):
                    use_alt = False
            if a.endswith(b) or b.startswith(a):
                use_alt = False
    if coverage < .55 and any(map(reliable, primary)):
        use_alt = False

    best = list(alternate if use_alt else primary)
    if use_alt:
        for i, word in enumerate(best):
            for ref in primary:
                if abs(ref.start - word.start) <= .24 and ref.text[0].isupper() and ref.key == word.key:
                    best[i] = replace(word, text=word.text.capitalize())
                    break
        mark = primary[-1].text[-1]
        if mark in ".?,!" and abs(primary[-1].end - best[-1].end) < .65:
            best[-1] = replace(best[-1], text=best[-1].text + mark)
    # Flag potentially meaningful disagreements for review.
    def qualifiers(span):
        return [w.key for w in span if w.key.isdigit() or w.key in ("не", "ні", "без")]
    if qualifiers(primary) != qualifiers(alternate):
        best[0] = replace(best[0], review=True)
    return best


def resolve_gap(primary, alternate):
    """Align near-matching terms inside a longer disagreement.

    A missing clause in one reading should not discard its useful words.
    Split only on a similar word with nearly the same onset in both readings.
    """
    left = right = 0
    for i, a in enumerate(primary):
        if len(a.key) < 4:
            continue
        for j in range(right, len(alternate)):
            b = alternate[j]
            if b.start > a.start + .22:
                break
            if b.start < a.start - .22 or len(b.key) < 4:
                continue
            if SequenceMatcher(None, a.key, b.key).ratio() < .72:
                continue
            yield from choose(primary[left:i], alternate[right:j])
            yield from choose([a], [b])
            left, right = i + 1, j + 1
            break
    yield from choose(primary[left:], alternate[right:])


def reconcile(primary, alternate):
    """Shared words anchor the two independent readings on the audio timeline."""
    matcher = SequenceMatcher(None, [w.key for w in primary], [w.key for w in alternate],
                              autojunk=False)
    merged = []
    left = right = 0
    for i, j, count in matcher.get_matching_blocks():
        for n in range(count):
            a, b = i+n, j+n
            if abs(primary[a].start - alternate[b].start) > .45:
                continue
            merged.extend(resolve_gap(primary[left:a], alternate[right:b]))
            merged.append(primary[a])
            left, right = a+1, b+1
    merged.extend(resolve_gap(primary[left:], alternate[right:]))
    return merged


def phrases(tokens, end):
    """Wrap at word boundaries. Pauses and existing punctuation outrank length."""
    result = []
    group = []
    def flush(stop):
        if not group:
            return
        text = " ".join(w.text for w in group)
        text = re.sub(r"(?<=[\w,]) І ", " і ", text)
        if result and result[-1]["text"].endswith(",") and text.startswith("І "):
            text = "і " + text[2:]
        else:
            text = text[:1].upper() + text[1:]
        start = round(group[0].start, 3)
        until = round(min(stop, group[-1].end + .48), 3)
        if until <= start:
            return
        cue = {"start": start, "end": until, "text": text}
        content = [w for w in group if len(w.key) >= 4]
        unknown = [w for w in content if not reliable(w)]
        if content:
            cue["lexicalCoverage"] = round(1 - len(unknown) / len(content), 3)
        if any(w.review for w in group) or len(unknown) >= 2 or any(len(w.key) >= 12 for w in unknown):
            cue["review"] = True
        result.append(cue)
        group.clear()

    for word in tokens:
        if group:
            elapsed = word.start - group[0].start
            gap = word.start - group[-1].end
            sentence = group[-1].text.endswith(("?", ".", "!"))
            if gap > 1.25 or (sentence and elapsed >= 2) or elapsed >= 9 or (
                elapsed >= 5 and (gap > .45 or group[-1].text.endswith(","))
            ) or sum(len(w.text)+1 for w in group) >= 100:
                flush(word.start)
        group.append(word)
    flush(end)
    return result
