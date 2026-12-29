# Solar System Explorer

A 3D solar system you explore by pointing and talking: aim at a planet with your hand or the mouse, and ask about *this planet* out loud.

[![The demo: the pointer rests on Saturn, "información de este planeta" is recognised, the camera flies to it and four cards open](docs/demo.gif)](https://mario-cu.github.io/solar-system-explorer/)

**[Open the explorer](https://mario-cu.github.io/solar-system-explorer/)**. It runs in the browser with nothing to install, and works with just the mouse too. The interface and the voice are in Spanish.

<sub>In the recording the sentences come from a script instead of a microphone; the rest is the real app.</sub>

## What you can do

| | Voice, after saying *«explorador»* | Hands | Mouse |
|---|---|---|---|
| Choose a planet | | Right index finger | Move over it |
| Hear about it | *«información de este planeta»* | | Click |
| Ask for a detail | *«anillos»*, *«tamaño»*, *«curiosidad»*… | | Click a card |
| Zoom in / out | | Left hand: open palm / two fingers | Wheel or buttons |
| Stop zooming | | Left fist | |
| Look further out | | Point near the edge | Move to the edge |
| Go back | *«resetear zoom»* | | <kbd>Esc</kbd> or 🏠 |
| Control time | *«pausar»*, *«reanudar»*, *«acelerar tiempo»*, *«reducir tiempo»* | | Buttons |
| Show / hide orbits | *«mostrar órbitas»*, *«ocultar órbitas»* | | Buttons |

Voice needs Chrome or Edge. Hands need a webcam and decent light. If either is missing or you refuse the permission, the rest keeps working.

## Run it

```bash
git clone https://github.com/Mario-Cu/solar-system-explorer
cd solar-system-explorer
npm start        # http://localhost:3000
npm test
```

You need Node 20 or later. There is no build step and there are no dependencies to install: any static server works. Use `localhost` or HTTPS, because browsers only give the camera and the microphone to secure pages.

## How it works

```mermaid
flowchart LR
    W[Webcam] --> H["MediaPipe<br>21 points per hand"]
    H -->|right hand| P[Pointer]
    H -->|left hand| Z[Zoom]
    M[Mouse] --> P
    M --> Z
    P --> R["Raycast:<br>which planet?"]
    V[Microphone] --> S["Web Speech API"]
    S --> C["Wake word and<br>fuzzy matching"]
    C -->|what| F{{Fusion}}
    R -->|which one| F
    F --> A["Camera, cards<br>and spoken reply"]
    Z --> A
```

- **Neither channel is enough alone.** "This planet" means nothing without the pointer, and pointing does not say what you want. Joining both is the idea behind Bolt's [*Put-That-There*](https://doi.org/10.1145/965105.807503) (1980), and the core of this project.
- **A wake word.** The microphone is always open, so commands only count for ten seconds after *«explorador»*. Each command, and each reply, renews them.
- **Forgiving speech.** Accents are ignored, words may be inflected, and one misheard letter is accepted in words of five letters or more.
- **One job per hand.** The right one points and the left one zooms, so moving the pointer never zooms by accident. The pointer is smoothed and survives a few lost frames.
- **It does not listen to itself.** Recognition stops while the app speaks.

```
index.html        page and import map (Three.js and MediaPipe, pinned, from a CDN)
js/app.js         joins voice, hands and mouse into actions
js/commands.js    wake word and command matching
js/handPoses.js   hand landmarks to pointer and zoom poses
js/scene.js       planets, orbits and camera
tests/            commands, topics, poses and assets
```

## What it is not

- **It is not to scale.** Real distances would leave the planets invisible, so sizes and orbits are compressed. The orbital periods keep their proportions, but the planets start at arbitrary positions.
- **Mercury wears the Moon's texture.** All moons share it too.
- **The gestures are not calibrated.** Their thresholds are fixed numbers, the same for every hand, camera and light, and there is no user study behind them.

## Privacy

The camera image is processed in your browser by MediaPipe and is never sent anywhere. Speech is different: Chrome and Edge do the recognition on their own servers, so they receive the audio while the app listens. Choose *Solo ratón* to use neither.

## Licence and credits

The code is [MIT](LICENSE). The textures are not mine and keep their own licences:

- Sun, planets, Moon and Milky Way: [Solar System Scope](https://www.solarsystemscope.com/textures/), [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).
- Earth's clouds and relief: from the [Three.js examples](https://github.com/mrdoob/three.js/tree/r170/examples/textures/planets) (MIT).

Built with [Three.js](https://threejs.org) and [MediaPipe Hand Landmarker](https://ai.google.dev/edge/mediapipe/solutions/vision/hand_landmarker).

Made by Mario Cobreros del Caz for a human-computer interaction course.
