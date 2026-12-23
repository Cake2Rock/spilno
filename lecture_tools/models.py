"""One-time downloads. No network access during transcription."""
import hashlib
import os
from pathlib import Path
import shutil
import tempfile
from urllib.request import urlopen

DIRECTORY = Path(os.getenv("SPILNO_MODELS", ".lecture/models"))
ASR = "https://huggingface.co/NeonIH/sherpa-onnx-nemo-fast-conformer-ctc-uk/resolve/57609af22ada6a140a99d55a93a2756c26a8383d/"
CHAR = "https://huggingface.co/ElectroUndead/sherpa-onnx-gigaam-ukrainian-ctc-int8/resolve/db7ab8d083ff068c318b5d2307ce20f603e9b0c7/"
OCR = "https://raw.githubusercontent.com/tesseract-ocr/tessdata_fast/main/"
FILES = {
    "model.onnx": (ASR, "5b9af6398da75051d6ee3db894871b51427b68c10c9e386a8137d24e2d033e00"),
    "tokens.txt": (ASR, "88d18ce24274bf277217363a7a50b3fbc6f3a991367b06ccb29e01dedec6b80a"),
    "giga/model.int8.onnx": (CHAR, "2183c73c1798b3da3b4b170894a3a539ba32e7d702d22caba3079ae545cedcb5"),
    "giga/tokens.txt": (CHAR, "f422825c3e5b53e7268c26dd125f76312be316f87e6f3a3564a409cf7fa3587b"),
    "ukr.traineddata": (OCR, "d59e53e2bded32f4445f124b4b00240fcac7e8044c003ab822ccb94f0b3db59b"),
    "eng.traineddata": (OCR, "7d4322bd2a7749724879683fc3912cb542f19906c83bcc1a52132556427170b2"),
}


def matches(path, expected):
    if not path.is_file():
        return False
    with path.open("rb") as file:
        return hashlib.file_digest(file, "sha256").hexdigest() == expected


def ensure_models(download=False):
    DIRECTORY.mkdir(parents=True, exist_ok=True)
    for name, (base, digest) in FILES.items():
        target = DIRECTORY / name
        if matches(target, digest):
            continue
        if not download:
            raise RuntimeError(f"{name}: run npm run lectures:setup")
        print("Downloading", name, flush=True)
        with tempfile.TemporaryDirectory(dir=DIRECTORY) as folder:
            target.parent.mkdir(parents=True, exist_ok=True)
            temporary = Path(folder) / target.name
            with urlopen(base + target.name, timeout=120) as source, temporary.open("wb") as out:
                shutil.copyfileobj(source, out, 1024 * 1024)
            if not matches(temporary, digest):
                raise RuntimeError(f"SHA-256 mismatch: {name}")
            temporary.replace(target)


if __name__ == "__main__":
    ensure_models(download=True)
    print("Models ready.")
