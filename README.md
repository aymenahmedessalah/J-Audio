# J-Audio Studio

Interactive browser-based virtual MIDI controller inspired by compact 25-key MPK-style keyboards.

## Run in GitHub Codespaces

1. Open this repository on the `feature/akai-mpk-simulator` branch.
2. Create or reopen a Codespace.
3. In the terminal run:

```bash
git pull origin feature/akai-mpk-simulator
npm install
npm run dev -- --host 0.0.0.0
```

4. Open forwarded port **5173** from the Ports tab.

## Audio

- Sampled instruments are loaded on the first played note from the FluidR3 GM soundfont.
- If the soundfont cannot be reached, the keyboard uses its local Web Audio synthesizer fallback.
- The browser needs an internet connection to download instrument samples the first time.

## Features

- 25 playable piano keys with mouse, touch and computer-keyboard input
- Sampled acoustic piano, electric piano, synth, bass and nylon guitar presets
- Eight drum pads with A/B banks
- Octave, tempo, metronome, master level, filter, attack and release controls
- Session recording, playback, clear and JSON export
- Responsive desktop and mobile layout

## Run locally

```bash
npm install
npm run dev
```

## Production build

```bash
npm run build
npm run preview
```
