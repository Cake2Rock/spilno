# PP-OCRv5 browser runtime

- The three ONNX models from the RapidAI/RapidOCR v3.9.2 catalog include the PP-OCRv5 mobile text detector and the East Slavic and English recognizers. They originate from PaddleOCR (Apache-2.0). Source URLs and SHA-256 hashes are in [the asset manifest](v1/manifest.json).
- Browser runtime: Microsoft ONNX Runtime Web 1.23.2 (MIT), OpenCV.js 4.11.0 via @techstark/opencv-js 4.11.0-release.1 (Apache-2.0), clipper-lib 6.4.2 (Boost Software License); vendored notices/licenses alongside assets.
- Character lists are extracted from the ONNX metadata with the same blank/space insertion as RapidOCR CTCLabelDecode. They contain no roster or personal aliases.
- The model weights and browser runtimes ship with this checkout. The standalone build test checks the files listed in the manifest against their SHA-256 hashes.
- The worker uses same-origin assets only. Images and decoded captions remain in browser memory. No external OCR API is used.

Additional notices for the bundled code

- [ONNX Runtime third-party notices](v1/ORT-ThirdPartyNotices.txt) ([upstream v1.23.2](https://github.com/microsoft/onnxruntime/blob/v1.23.2/ThirdPartyNotices.txt))
- [Clipper license](v1/CLIPPER-LICENSE.txt) ([Boost Software License 1.0](https://www.boost.org/LICENSE_1_0.txt))
- [JSBN license](v1/JSBN-LICENSE.txt) for the arithmetic bundled with Clipper ([source](https://github.com/andyperlitch/jsbn/blob/master/LICENSE))
