# FloodWatch

FloodWatch is a browser-based cybersecurity game that uses simplified network simulations to teach how denial-of-service attacks affect clients, networks, and servers. Players inspect live traffic, collect evidence, identify an attack, and choose a defense that restores service.

The completed game includes:

- Level 1: SYN Flood
- Level 2: UDP Flood
- Level 3: HTTP Flood
- Level 4: DNS Amplification
- Final Knowledge Challenge

The simulations are intentionally reduced and simplified for teaching. FloodWatch does not generate real network attacks or send traffic outside the game.

## Live site

[Play FloodWatch](https://flood-watch-gamma.vercel.app/#home)

## Running locally

Install Node.js 20.19 or newer, then run:

```bash
npm install
npm run dev
```

Open the local URL printed by Vite, usually `http://localhost:5173`.

## Gameplay

Each mission begins with normal client traffic before an attack appears. The player investigates devices and packets, collects enough evidence to report the attack, and then compares mitigation choices. A mission is completed when the correct defense recovers the network. Completing all four missions unlocks the Final Knowledge Challenge.

Progress and settings are saved in browser storage.

## Tests and production build

Run the automated tests:

```bash
npm test
```

Create and preview a production build:

```bash
npm run build
npm run preview
```

`node_modules/` contains installed packages and can be recreated with `npm install`. `dist/` contains generated production output and can be recreated with `npm run build`.

## Project structure

```text
FloodWatch/
├── src/
│   ├── glossary/         # Shared glossary data and interactive glossary text
│   ├── panels/           # Reusable panels, mission catalog, and progress tracking
│   │   └── networkVisuals/  # Backlog, bandwidth, and hosted website SVG visuals
│   ├── game/
│   │   ├── gameEngine.js # Shared mission, evidence, and choice state
│   │   ├── trafficSimulation.js # Shared traffic clock and packet playback
│   │   ├── finalQuizContent.js  # Final quiz questions and scoring
│   │   └── levels/       # Level simulations, configuration, and educational content
│   ├── pages/            # Route-level page assembly and mission coordination
│   ├── styles/           # Global, layout, and glossary styles
│   └── main.js           # Application entry point and hash router
├── test/                 # Automated engine, gameplay, settings, and glossary tests
├── index.html            # Browser entry document
└── package.json          # Scripts and development dependencies
```

