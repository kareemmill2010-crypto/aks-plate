# AK's Plate

A calorie log that runs in Safari and lives on the Home Screen. Take a photo of your food and the phone itself works out what it is and roughly how many calories it has.

- The food scanner runs on the phone: no account, no key and no cost per scan, and its photos never leave the phone.
- Words on bottles, cans and packets are read on the phone too (PP-OCRv6 small by PaddlePaddle, Apache 2.0, ONNX files from the RapidOCR package, weights stored in 8 bits here), then matched to `data/brands.txt`.
- Optional: a large vision model at Groq reads the photo instead, when the owner has typed their own Groq key into Settings. The key is kept only in the phone's storage. While it is on, food photos are sent to Groq.
- After the scanner is downloaded once (about 117 MB, on Wi-Fi), everything except looking up a barcode works with no signal.
- The log is stored on the phone only. Settings has a backup file you can save and load.

## Where things come from

| Part | Source | Licence |
|---|---|---|
| Food recogniser | SigLIP 2 Base (32 px patches, 256 px), Google, converted to 8-bit ONNX for this app | Apache 2.0 |
| Calories, protein, carbs, fat | Recipes written for this app, added up from per-gram values in the Nutrition5k ingredient table, which come from USDA FoodData Central | CC BY 4.0 / public domain |
| Amount from the photo | A small model trained for this app on weighed plates from Nutrition5k (Google Research) | CC BY 4.0 |
| Packet lookup | Open Food Facts (only the barcode number is sent) | ODbL |
| Runs the recogniser | ONNX Runtime Web, Microsoft | MIT |
| Reads barcodes | zxing-wasm / ZXing-C++ | MIT / Apache 2.0 |
| Font | Gabarito | SIL OFL 1.1 |

Nutrition5k: Thames et al., "Nutrition5k: Towards Automatic Nutritional Understanding of Generic Food", CVPR 2021. Changes: the ingredient values were combined into recipes, and photo features were used to train a small model.

The pictures in `art/` were made in Blender for this app.

## It is an estimate

Every number is an estimate, not a measurement. The Settings page says how far off it was on weighed plates.
