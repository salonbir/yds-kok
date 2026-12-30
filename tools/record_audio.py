"""Records every word and example sentence in content/roots and content/grammar with the Kokoro voice model (Apache 2.0).

    pip install kokoro-onnx==0.6.1 soundfile
    python tools/record_audio.py <folder with kokoro-v1.0.onnx and voices-v1.0.bin> [part parts]

`0 3`, `1 3` and `2 3` in three windows share the work.

Only missing recordings are made, so run it again after adding or editing content, then restart the API.
Recordings that no text uses any more are listed, not deleted. File names must match AudioCatalog.cs.
"""
import hashlib
import json
import os
import sys
from pathlib import Path

import numpy as np
import onnxruntime as ort
import soundfile as sf
from kokoro_onnx import Kokoro

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "backend/src/YdsApp.Api/wwwroot/audio"
VOICE = "af_heart"

# Same spelling, different stress as a noun and as a verb. On its own the model cannot know which is meant.
STRESS = {
    "verb|conduct": "kəndˈʌkt", "verb|converse": "kənvˈɜːs", "noun|content": "kˈɑːntɛnt", "noun|contract": "kˈɑːntɹækt", "verb|contract": "kəntɹˈækt",
    "verb|extract": "ɛkstɹˈækt", "verb|object": "əbdʒˈɛkt", "verb|permit": "pɚmˈɪt", "verb|produce": "pɹədˈuːs",
    "noun|project": "pɹˈɑːdʒɛkt", "verb|project": "pɹədʒˈɛkt", "noun|prospect": "pɹˈɑːspɛkt", "verb|reject": "ɹɪdʒˈɛkt",
    "noun|subject": "sˈʌbdʒɛkt", "adjective|subject": "sˈʌbdʒɛkt", "verb|suspect": "səspˈɛkt", "verb|transfer": "tɹænsfˈɜː",
    "verb|transport": "tɹænspˈɔːɹt", "verb|export": "ɛkspˈɔːɹt", "verb|graduate": "ɡɹˈædʒuːˌeɪt", "verb|interrupt": "ˌɪntɚɹˈʌpt",
    "adjective|abstract": "ˈæbstɹækt", "noun|abstract": "ˈæbstɹækt",
    "noun|advocate": "ˈædvəkət",
    "verb|multiply": "mˈʌltɪplˌaɪ", "adjective|homogeneous": "hˌoʊmədʒˈiːniəs", "noun|generosity": "dʒˌɛnɚɹˈɑːsᵻɾi",
    "noun|refund": "ɹˈiːfʌnd", "verb|attribute": "ɐtɹˈɪbjuːt", "verb|distribute": "dᵻstɹˈɪbjuːt",
}

# The same problem inside sentences: what the model reads -> what it should read.
IN_SENTENCE = {
    "Metals conduct electricity better than wood.": ("kˈɑːndʌkt", "kəndˈʌkt"),
    "The new law permits shops to open on Sundays.": ("pˈɜːmɪts", "pɚmˈɪts"),
    "The police suspect him of selling stolen cars.": ("sˈʌspɛkt", "səspˈɛkt"),
    "The dentist had to extract two teeth.": ("ˈɛkstɹækt", "ɛkstɹˈækt"),
    "Metals contract when they cool.": ("kˈɑːntɹækt", "kəntɹˈækt"),
    "Lead in the water exceeded the permissible level.": ("lˈiːd ", "lˈɛd "),
    "Pandas live almost exclusively on bamboo.": ("lˈaɪv", "lˈɪv"),
    "Early medical intervention increases the chance of survival.": ("ˈɪŋkɹiːsᵻz", "ɪŋkɹˈiːsᵻz"),
    "In case of fire, use the stairs.": ("jˈuːs", "jˈuːz"),
    "The factory had to close because of the crisis.": ("klˈoʊs", "klˈoʊz"),
    "Many residents object to building a new airport.": ("ˈɑːbdʒɛkt", "əbdʒˈɛkt"),
    "People who exercise live longer.": ("lˈaɪv", "lˈɪv"),
    "Blood transports oxygen around the body.": ("tɹˈænspɔːɹts", "tɹænspˈɔːɹts"),
    "Italy exports wine to many countries.": ("ˈɛkspɔːɹts", "ɛkspˈɔːɹts"),
    "The factory exports half of its products.": ("ˈɛkspɔːɹts", "ɛkspˈɔːɹts"),
    "Education increases social mobility.": ("ˈɪŋkɹiːsᵻz", "ɪŋkɹˈiːsᵻz"),
    "Smoking significantly increases the risk of cancer.": ("ˈɪŋkɹiːsᵻz", "ɪŋkɹˈiːsᵻz"),
    "The teacher uses visual materials in class.": ("jˈuːsᵻz", "jˈuːzᵻz"),
    "The factory uses a new process to clean water.": ("jˈuːsᵻz", "jˈuːzᵻz"),
    "The company uses aggressive advertising.": ("jˈuːsᵻz", "jˈuːzᵻz"),
    "She is a strong advocate of women's rights.": ("ˈædvəkˌeɪt", "ˈædvəkət"),
    "Advocates of the plan say it will create jobs.": ("ˈædvəkˌeɪts", "ˈædvəkəts"),
    "The club's finances are in bad shape.": ("faɪnˈænsᵻz", "fˈaɪnænsᵻz"),
    "Bacteria multiply quickly in warm food.": ("mˌʌltɪplˈaɪ", "mˈʌltɪplˌaɪ"),
    "Multiply six by seven.": ("mˌʌltɪplˈaɪ", "mˈʌltɪplˌaɪ"),
    "The population of the island is homogeneous.": ("həmˈoʊdʒniəs", "hˌoʊmədʒˈiːniəs"),
    "Mix the ingredients until they form a homogeneous mass.": ("həmˈoʊdʒniəs", "hˌoʊmədʒˈiːniəs"),
    "You will get a full refund if the concert is cancelled.": ("ɹᵻfˈʌnd", "ɹˈiːfʌnd"),
    "Volunteers distributed food to the refugees.": ("dˈɪstɹɪbjˌuːɾᵻd", "dᵻstɹˈɪbjuːɾᵻd"),
    "The money was distributed equally.": ("dˈɪstɹɪbjˌuːɾᵻd", "dᵻstɹˈɪbjuːɾᵻd"),
    "We were touched by their generosity.": ("ˈɔsᵻɾi", "ˈɑːsᵻɾi"),
    "The library was built thanks to the generosity of one man.": ("ˈɔsᵻɾi", "ˈɑːsᵻɾi"),
}


def texts():
    """(text that names the file, text to say, is it a single word)"""
    for path in sorted((ROOT / "content/roots").glob("*.json")):
        for word in json.loads(path.read_text(encoding="utf-8"))["words"]:
            yield f"{word['pos']}|{word['lemma']}", word["lemma"], True
            for example in word["examples"]:
                yield example["en"], example["en"], False
    for path in sorted((ROOT / "content/grammar").glob("*.json")):
        for topic in json.loads(path.read_text(encoding="utf-8"))["topics"]:
            for card in topic["cards"]:
                for example in card["examples"]:
                    # The stars only mark a part on the screen.
                    text = example["en"].replace("*", "")
                    yield text, text, False


def main():
    model = Path(sys.argv[1])
    part, parts = (int(sys.argv[2]), int(sys.argv[3])) if len(sys.argv) > 3 else (0, 1)
    options = ort.SessionOptions()
    options.intra_op_num_threads = max(1, os.cpu_count() // 2 // parts)
    kokoro = Kokoro.from_session(ort.InferenceSession(str(model / "kokoro-v1.0.onnx"), options, providers=["CPUExecutionProvider"]), str(model / "voices-v1.0.bin"))
    OUT.mkdir(parents=True, exist_ok=True)
    wanted, made = set(), 0
    for i, (key, text, is_word) in enumerate(texts()):
        name = hashlib.sha256(key.encode()).hexdigest()[:20] + ".mp3"
        wanted.add(name)
        if i % parts != part or (OUT / name).exists():
            continue
        phonemes = STRESS.get(key)
        if text in IN_SENTENCE:
            wrong, right = IN_SENTENCE[text]
            phonemes = kokoro.tokenizer.phonemize(text, "en-us")
            assert wrong in phonemes, f"{text}: expected {wrong} in {phonemes}"
            phonemes = phonemes.replace(wrong, right, 1)
        audio, rate = kokoro.create(phonemes or text, voice=VOICE, speed=0.85 if is_word else 0.92, lang="en-us", is_phonemes=phonemes is not None)
        # Same loudness everywhere, and a short silence so the end is not cut off by the player.
        audio = np.concatenate([audio * (0.85 / max(np.abs(audio).max(), 1e-6)), np.zeros(int(rate * 0.15), audio.dtype)])
        # Written under another name first: a file that was only half written must not count as recorded.
        partial = OUT / (name + ".part")
        sf.write(partial, audio, rate, format="MP3", subtype="MPEG_LAYER_III", bitrate_mode="VARIABLE", compression_level=0.6)
        partial.replace(OUT / name)
        made += 1
    unused = sorted(p.name for p in OUT.glob("*.mp3") if p.name not in wanted)
    print(f"{len(wanted)} recordings wanted, {made} made now, {len(unused)} no longer used: {unused}")


if __name__ == "__main__":
    main()
