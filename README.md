# Głębia

Zamienia zwykłe zdjęcie w zdjęcie 3D, które rusza się za myszką (na telefonie: za palcem albo przechyleniem).
Mapę głębi liczy AI **na urządzeniu**: bez internetu, bez konta i bez wysyłania zdjęć.

## Jak używać

1. Otwórz zdjęcie (przycisk, przeciągnięcie albo Ctrl+V).
2. **Efekt**: siła, punkt obrotu i rodzaj ruchu.
3. **Głębia**: jeśli AI się pomyli, popraw mapę pędzlem (bliżej, dalej, wygładź) albo wczytaj własną.
4. **Zapisz**:
   - **Post na Facebooka**: `nazwa.png` i `nazwa_depth.png`. Na komputerze przeciągnij oba naraz do nowego posta.
   - **Strona HTML**: jeden plik, działa w każdej przeglądarce.
   - **Film**: 5 sekund w pętli.

## Pliki do pobrania

GitHub → **Actions** → ostatni udany *Build* → *Artifacts*. Tag `v*` tworzy też Release.

| System | Plik |
|---|---|
| Windows 10/11 | `Glebia-…-portable.exe` (bez instalacji) |
| Linux | `Glebia-….AppImage` |
| Android 7+ | `Glebia-…-android.apk` |

Aby nowsze APK instalowało się na starszym, dodaj w repo sekrety `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEYSTORE_PASSWORD`,
`ANDROID_KEY_ALIAS` i `ANDROID_KEY_PASSWORD`. Bez nich każdy APK ma inny klucz testowy i starą wersję trzeba najpierw odinstalować.

## Dla programisty

`npm install`, `npm start`, `npm test`, `npm run test:e2e`. Aplikacja jest w `src/app` (czysty JS), okno w `src/main`.

## Licencje

Kod: MIT. Model [Depth Anything V2 Small](https://github.com/DepthAnything/Depth-Anything-V2) (Apache 2.0) w wersji ONNX
z [fabio-sim/Depth-Anything-ONNX](https://github.com/fabio-sim/Depth-Anything-ONNX), zmniejszony do 8 bitów (`tools/model.py`).
ONNX Runtime i Capacitor: MIT. Fonty Geist i JetBrains Mono: OFL.
