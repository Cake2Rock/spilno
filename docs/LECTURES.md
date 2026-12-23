# Lecture recordings, timestamps, and notes

The **Конспект** (Lecture notes) page works with local recordings, timed captions, and saved projects. The browser selects key moments and notes. An optional Python service handles speech recognition, slide extraction, and imports from external sources.

## Try the example without installing models

1. Select **Відкрити субтитри чи проєкт** (Open subtitles or project) and choose [memory.vtt](../examples/memory.vtt).
2. Select **Додати запис для перегляду** (Add recording for playback) and choose [memory.webm](../examples/memory.webm).
3. In **Важливі моменти** (Key moments), select `00:00:07` to see three numbers, `00:00:28` to check their reverse order, and `00:00:35` to see the homework assignment.

This 42-second slide sequence has no audio. It demonstrates timestamp selection and playback. Use a recording with spoken audio to test transcription.

## Local processing

1. **Open a recording.** The [lecture page](../src/features/lectures/lecture-page.tsx) opens the file in the browser. Select **Зчитати слайди** (Read slides) if needed. **Розпізнати мовлення** (Transcribe speech) sends the file to the Python service on the same computer.
2. **Stream results.** The [local server](../lecture_tools/server.py) listens on `127.0.0.1:8898` and accepts one recording at a time from the demo on port `8897`. It streams partial results and deletes its temporary copy when processing finishes or it detects a disconnect.
3. **Split the audio.** The [speech module](../lecture_tools/speech.py) uses FFmpeg to produce 16 kHz mono audio. The [windowing algorithm](../lecture_tools/windows.py) looks for pauses between 9 and 16 seconds into each segment. The final segment may be shorter or last up to 17 seconds. Both decoders receive up to one second of context on either side. Each word belongs to the segment containing its midpoint.
4. **Align transcripts.** Two CTC models decode the same audio through [sherpa-onnx](https://github.com/k2-fsa/sherpa-onnx). The [alignment module](../lecture_tools/alignment.py) matches words by time. When the models disagree, it compares phrase completeness and Ukrainian dictionary coverage. The `lexicalCoverage` field measures the fraction of words at least four characters long that appear in the dictionary. It cannot establish transcription accuracy.
5. **Read slides.** The [slide module](../lecture_tools/slides.py) compares frames every three seconds. Tesseract reads Ukrainian and English text, processing columns and diagram regions separately. For small print in columns, the module compares words at two scales. It retains briefly displayed slides when enough legible text is available.
6. **Flag words for review.** The [term checker](../lecture_tools/terms.py) compares unusual words with the slide visible at the midpoint of each utterance. **Перевірити** (Review) collects suggested corrections, utterances with several unfamiliar words, and disagreements about numbers or negations. Saving a manual edit clears the flag.
7. **Select notes.** The [browser](../src/features/lectures/notes.ts) selects excerpts. When several keywords link a slide to a spoken explanation, separate timestamps let the reader play the explanation or jump to the slide. The group database and its backups exclude the recording, transcript, and notes.

To review a line, attach the recording, select the pencil beside the text, and choose **Прослухати фрагмент** (Play excerpt). Playback starts up to 0.25 seconds before the line and stops at its end. Select the timestamp instead for continuous playback.

## Key moments

The [timestamp selector](../src/features/lectures/moments.ts) looks for slide headings, explanations, questions, assignments, and instructions for the next class. If an utterance shares keywords with a visible slide heading, the selector can move the timestamp to the spoken explanation. It filters out duplicates and closely spaced markers, leaving up to ten moments. Short recordings may yield fewer.

Select a timestamp to hear the surrounding discussion. Editing the transcript recalculates the list. **Таймкоди · TXT** (Timestamps) exports the time and title of each moment. Homework references never create calendar deadlines automatically.

## Import from a link

The [link parser](../src/features/lectures/sources.ts) sends the local service the source ID and, for Google Drive, the resource key if present. Imports require an internet connection. Neither the group database nor exported project files store the link.

- [YouTube](../lecture_tools/youtube.py) retrieves captions through [youtube-transcript-api](https://pypi.org/project/youtube-transcript-api/). It tries Ukrainian, English, Russian, then any other available track. Access depends on YouTube. Analysis uses the caption text and timestamps. The [embedded player](https://developers.google.com/youtube/iframe_api_reference) handles playback, so the service never downloads the video for slide extraction.
- [Google Drive](../lecture_tools/drive.py) streams a directly downloadable file to the browser, which opens it like a local recording. The service does not use Classroom credentials. For large files that require a Google confirmation page, download the file first and open the local copy.

If the browser blocks autoplay, start playback in the embedded player. **Відкрити на YouTube** (Open on YouTube) opens the video at the most recently selected timestamp.

## Compare note selection methods

[TF-IDF](../src/features/lectures/text-rank.ts) weights terms. Cosine similarity measures how closely excerpts match, and TextRank scores each excerpt by its connections to the others. Overlapping time intervals link speech to slides.

| Mode                                   | How excerpts are selected                                                          |
| -------------------------------------- | ---------------------------------------------------------------------------------- |
| Лише мовлення (Speech only)            | Ranks transcript excerpts alone.                                                   |
| Фіксована вага (Fixed weighting)       | Gives equal weight to the TextRank score and similarity to the other source.       |
| Адаптивний відбір (Adaptive selection) | Reduces the weight of a match when slide recognition is weak or few terms overlap. |

For long lectures, the selector draws excerpts from different parts of the recording. Duplicate detection accounts for numbers, conditions, and negations. Selected excerpts retain recognition errors. Check names, formulas, numbers, and negations against the recording. The slide detector may miss dark slides or slides shown very briefly.

To compare the modes, request the same number of notes in each. Mark the lecturer’s main points manually, then count the points covered, redundant excerpts, and missed qualifications. OCR confidence alone cannot measure accuracy across the lecture.

## Command-line processing

After running `npm.cmd run lectures:setup`, run the following command in PowerShell with your video path. Choose an output directory that does not exist yet.

```powershell
npm.cmd run lectures:cli -- "C:\Video\lecture.mp4" --output transcripts/lecture
```

Add `--audio-only` to skip slide extraction. The command writes `lecture.json`, `speech.txt`, and `speech.srt`. Import the JSON file in **Конспект** (Lecture notes) to view the selected excerpts.

The local web interface accepts files up to 4 GiB. The processor handles recordings up to six hours long. Seeking requires browser support for the video codec.

## Installation and sources

Tested on Windows with 64-bit Python 3.12 and Node.js 24. Setup installs packages in `.lecture/venv` and downloads approximately 690 MB of models separately. The [downloader](../lecture_tools/models.py) verifies SHA-256 checksums. Once installed, local transcription works offline. To update an existing installation, run `npm.cmd run lectures:setup` and restart the demo.

- [NVIDIA FastConformer](https://huggingface.co/nvidia/stt_ua_fastconformer_hybrid_large_pc), with the CTC model converted to ONNX by [NeonIH](https://huggingface.co/NeonIH/sherpa-onnx-nemo-fast-conformer-ctc-uk), licensed under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- [GigaAM Ukrainian CTC INT8](https://huggingface.co/ElectroUndead/sherpa-onnx-gigaam-ukrainian-ctc-int8) provides the second decoder. Check each model’s terms before redistributing its weights.
- [wordfreq](https://github.com/rspeer/wordfreq) supplies Ukrainian vocabulary data as a Python dependency.
- [Tesseract tessdata_fast](https://github.com/tesseract-ocr/tessdata_fast) provides language data under Apache 2.0.
- [imageio-ffmpeg](https://github.com/imageio/imageio-ffmpeg) supplies the FFmpeg executable through its Python package.
