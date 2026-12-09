#!/usr/bin/env python3
"""DAX lecture pipeline - cue compiler.
Turns word timestamps into sync cues for the player.
Rule (decoded from Tuto): a cue fires at word_start - 150ms, floored at 0.
Usage: python3 cue_compiler.py <words.json> [--anchors word=elementId:action ...]
Emits the cues array to embed in the step's JSON.
"""
import sys, json

SYNC_LEAD_MS = 150

def _norm(t):
    return t.lower().strip(".,!?;:\"'()-")

def find_phrase(words, phrase):
    toks=[_norm(t) for t in phrase.split() if _norm(t)]
    lower=[_norm(w["text"]) for w in words]
    if not toks: return None
    n=min(3,len(toks))
    for i in range(len(lower)-n+1):
        if lower[i:i+n]==toks[:n]: return i
    for i,w in enumerate(lower):
        if w==toks[0]: return i
    return None

def compile_cues(words, anchors=None, reveals=None):
    cues = [{"t": max(0, w["offset_ms"] - SYNC_LEAD_MS), "kind": "word", "word": i}
            for i, w in enumerate(words)]
    if anchors:
        lower = [w["text"].lower().strip(".,!?") for w in words]
        for a in anchors:
            word, rest = a.split("=", 1)
            target, action = rest.split(":", 1)
            if word.lower() in lower:
                i = lower.index(word.lower())
                cues.append({"t": max(0, words[i]["offset_ms"] - SYNC_LEAD_MS),
                             "kind": "action", "target": target, "action": action})
    if reveals:
        for elId, phrase in reveals:
            t=0
            if phrase:
                i=find_phrase(words, phrase)
                if i is None:
                    print(f"WARN: revealAt not found: {elId} <- {phrase!r}")
                else:
                    t=max(0, words[i]["offset_ms"]-100)
            cues.append({"t": t, "kind": "reveal", "target": elId})
    cues.sort(key=lambda c: c["t"])
    return cues

if __name__ == "__main__":
    data = json.load(open(sys.argv[1]))
    anchors = [a for a in sys.argv[2:] if "=" in a]
    print(json.dumps(compile_cues(data["words"], anchors), ensure_ascii=False, indent=1))
