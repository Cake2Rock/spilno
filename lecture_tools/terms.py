"""Use the slide visible during a cue as a small, time-local glossary."""
from difflib import SequenceMatcher
import re

from .alignment import lexicon

TERM = re.compile(r"[А-Яа-яІіЇїЄєҐґ'ʼ’]+")
PROTECTED = {"не", "ні", "без", "якщо", "лише", "до", "від", "за"}


def glossary(slide):
    return {s.lower() for s in TERM.findall(slide["text"])
            if len(s) >= 6 and s.lower() in lexicon()}


def correction(raw, terms):
    key = raw.lower()
    if len(key) < 6 or key in lexicon() or key in terms:
        return raw
    matches = [s for s in terms if s[:2] == key[:2] and s[-1] == key[-1]
               and abs(len(s) - len(key)) <= 2
               and SequenceMatcher(None, key, s).ratio() >= .86]
    if len(matches) != 1:
        return raw
    return matches[0].capitalize() if raw[0].isupper() else matches[0]


def resolve(text, terms):
    def join(match):
        first, second = match.groups()
        if first.lower() not in PROTECTED and (first + second).lower() in terms:
            return first + second
        return match[0]

    # A split is repaired only when the joined form actually occurs on this slide.
    text = re.sub(r"\b([А-Яа-яІіЇїЄєҐґ]{2,4}) ([а-яіїєґ]{3,})\b", join, text)
    return TERM.sub(lambda m: correction(m[0], terms), text)


def check_terms(cues, slides):
    known = [(s, glossary(s)) for s in slides if s["confidence"] >= .80]
    output = []
    for cue in cues:
        mid = (cue["start"] + cue["end"]) / 2
        terms = next((terms for s, terms in known if s["start"] <= mid < s["end"]), None)
        improved = resolve(cue["text"], terms) if terms else cue["text"]
        if improved != cue["text"]:
            output.append({**cue, "text": improved, "review": True})
        else:
            output.append(cue)
    return output
