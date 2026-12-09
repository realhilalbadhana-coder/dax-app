#!/usr/bin/env python3
"""DAX lecture pipeline - assembler.
spec (authoring JSON) + audio/*.words.json + slide layouts -> publishable script.json (dax-lecture/1).
Usage: python3 assemble_lecture.py <spec.json> <audio_dir> <layouts.json> <out script.json>
"""
import json, sys, os
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from cue_compiler import compile_cues

def assemble(spec_path, audio_dir, layouts_path):
    spec = json.load(open(spec_path))
    layouts = json.load(open(layouts_path))
    elmap = {}
    for sl in layouts["slides"]:
        for el in sl["elements"]:
            elmap[el["id"]] = el
    steps = []
    for slide in spec["slides"]:
        for st in slide["steps"]:
            wj = json.load(open(os.path.join(audio_dir, st["id"] + ".words.json")))
            words = wj["words"]
            reveals = [(eid, elmap.get(eid, {}).get("revealAt")) for eid in st["elements"]]
            cues = compile_cues(words, st.get("anchors", []), reveals)
            step = {
                "id": st["id"], "label": slide["label"], "slideId": slide["id"],
                "elementIds": st["elements"],
                "audio": {"src": f"audio/{st['id']}.mp3", "text": st.get("caption", ""),
                          "spokenText": st["spoken"], "voice": wj.get("voice", "gemini-achird"),
                          "durationMs": words[-1]["offset_ms"] + words[-1]["duration_ms"]},
                "cues": cues,
                "words": [{"t": w["text"], "start": w["offset_ms"], "end": w["offset_ms"] + w["duration_ms"]} for w in words],
            }
            if st.get("mcq"): step["mcq"] = dict(st["mcq"], elementId=st["elements"][-1] if st["elements"][-1].startswith("mcq") else st["mcq"].get("elementId", "mcq"))
            if st.get("takeInput"): step["takeInput"] = st["takeInput"]
            steps.append(step)
    script = {
        "schemaVersion": "dax-lecture/1",
        "scriptId": spec["lecture"], "rootScriptId": spec["lecture"], "revision": 1,
        "status": "DRAFT", "label": spec["title"], "accessTier": "free",
        "metadata": {
            "subject": "Physics", "classLevel": "Class 11", "board": "JKBOSE/NCERT",
            "chapter": "Units and Measurements", "ncertSection": "keph101 1.1-1.2",
            "voice": "gemini-achird", "fontFamily": "Kalam", "language": "Hinglish",
            "script": "roman", "tone": "friendly-bhai",
        },
        "slides": layouts["slides"],
        "steps": steps,
    }
    return script

if __name__ == "__main__":
    s = assemble(sys.argv[1], sys.argv[2], sys.argv[3])
    json.dump(s, open(sys.argv[4], "w"), ensure_ascii=False, indent=1)
    print(f"{len(s['steps'])} steps, {len(s['slides'])} slides -> {sys.argv[4]}")
