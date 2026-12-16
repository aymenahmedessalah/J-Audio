# J-Audio Studio

Interactive browser-based virtual keyboard and beat-pad studio built with React, Vite and Web Audio API.

## Run in GitHub Codespaces

1. Open this repository and switch to the `feature/akai-mpk-simulator` branch.
2. Create a Codespace on that branch.
3. Wait for the automatic `npm install` setup to finish.
4. In the Codespaces terminal, run:

```bash
npm run dev
```

5. Open the forwarded port **5173** from the Ports tab. The Codespaces configuration is set to open it in the browser automatically.

Vite listens on `0.0.0.0:5173`, which allows Codespaces port forwarding to reach the development server.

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

## Features
- 25 playable piano keys with mouse, touch and computer-keyboard input
- Polyphonic synthesized voices and selectable instrument tones
- Eight synthesized drum pads with A/B banks
- Octave, tempo, master level, filter, attack and release controls
- Session recording, playback, clear and JSON export
- Responsive desktop and mobile layout

Audio is generated locally in the browser. No backend or account is required.
