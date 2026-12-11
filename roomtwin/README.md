# RoomTwin — Personal 3D Voxel Digital Room (Version 1)

RoomTwin turns photographs of your actual bedroom into an interactive, Minecraft-inspired 3D voxel reconstruction scaled to your real **14 × 12 × 10 ft** room dimensions, while automatically filtering out everyday clutter.

---

## Project Structure

```text
roomtwin/
├── package.json                  # Root script runner (dev, build)
├── .env.example                  # Backend AI Vision API configuration template
├── server/                       # Express + TypeScript AI analysis backend
│   └── src/
│       ├── index.ts              # /api/health, /api/demo-room, /api/analyze-room
│       ├── config/env.ts         # Provider-independent env configuration
│       ├── prompts/              # Multi-photo spatial + decluttering prompt
│       ├── providers/            # Gemini, OpenAI, and Anthropic Vision adapters
│       ├── schemas/              # Zod validation, coordinate clamping, clutter filter
│       └── data/demoRoomScene.ts # Calibrated 14x12x10 ft Demo Preset
└── client/                       # React + TypeScript + Vite + React Three Fiber
    └── src/
        ├── App.tsx               # App state, modes, upload/edit orchestration
        ├── types/scene.ts        # Scene JSON & future Version 2 activity contracts
        ├── utils/persistence.ts  # LocalStorage persistence (scene, camera, exclusions)
        ├── services/             # Backend API client + future integration stubs
        └── components/
            ├── scene/            # RoomCanvas, RoomArchitecture, procedural 8-bit textures, voxel furniture
            └── ui/               # TopBar, UploadModal, ObjectInspector, CameraControlsBar, SettingsModal
```

---

## Installation & Local Development

1. **Install dependencies** (from `roomtwin/`):
   ```bash
   npm run install:all
   ```

2. **Configure environment variables**:
   Copy `.env.example` to `.env` inside `roomtwin/` and add your preferred Vision API key:
   ```env
   PORT=4000
   AI_PROVIDER=gemini
   GEMINI_API_KEY=your_key_here
   GEMINI_MODEL=gemini-2.5-flash
   ```
   Supported providers: `gemini`, `openai` (`OPENAI_API_KEY`), `anthropic` (`ANTHROPIC_API_KEY`), or `demo` (when no API key is configured).

3. **Start both frontend and backend**:
   ```bash
   npm run dev
   ```
   - Frontend: `http://localhost:5173`
   - Backend API: `http://localhost:4000`

4. **Production build check**:
   ```bash
   npm run build
   ```

---

## Coordinate System (14 × 12 × 10 ft)

- **1 Three.js world unit = 1 foot**
- **X-axis (`0` to `14` ft)**: Bookshelves/window wall (`X = 0`) toward the teal accent wall & entrance doorway (`X = 14`).
- **Z-axis (`0` to `12` ft)**: Dark striped wardrobe & side door wall (`Z = 0`) toward the workstation desk, mirror & chalkboard wall (`Z = 12`).
- **Y-axis (`0` to `10` ft)**: Light marble floor (`Y = 0`) to blue-and-white false ceiling (`Y = 10`).

---

## Known Limitations (Version 1)

- Single-room monocular photographs cannot measure hidden recesses or exact millimeter clearances; RoomTwin uses visual proportion estimates inside the `14 × 12 × 10 ft` bounds and provides **Edit Mode** controls (3D drag gizmo + numeric X/Y/Z, rotation, and dimension inputs) for fine-tuning.
- Local persistence uses browser `localStorage`; scene edits remain on the current browser/machine unless exported via **Settings -> Export Scene JSON**.
- Future live telemetry (music playback, PC active/idle tracking, study timer, virtual voxel avatar, day/night automation) is stubbed in `client/src/services/futureIntegrations.ts` and intentionally left inactive in Version 1.
