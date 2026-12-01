# Tablet Mixer for Ableton Live

A touch mixing desk for Ableton Live 12 on an Android tablet (built for the Galaxy Tab S7 FE, landscape):
multitouch faders, sends, device slots, automation recording, transport, undo and change history. The surface
follows the open set; nothing is mapped by hand.

```
remote-script/TabletMixer   Remote Script inside Live (fork of AbletonOSC, Python)
bridge/src                  Node.js bridge: OSC to Live, WebSocket to the tablet, serves the app (no dependencies)
web/                        Tablet app: TypeScript without a framework, served with types stripped (no build step)
android/                    Optional APK: a minimal fullscreen WebView wrapper (build later)
tools/phase0                Phase 0 measurement scripts
```

Protocol between the parts: `PROTOCOL.md`.

## Requirements

- macOS, Ableton Live 12 (Suite tested, 12.4), Node.js 23.6 or newer (`brew install node`)
- For the tablet: `adb` (`brew install android-platform-tools`)

## Set up once

1. `scripts/install-remote-script.sh` copies the Remote Script into `~/Music/Ableton/User Library/Remote Scripts`.
   Run it again after changing the script, then reselect the control surface (or restart Live).
2. Live: Settings > Link, Tempo & MIDI > Control Surface: **TabletMixer** (input and output: None).
3. Tablet: Settings > About tablet > Software information > tap Build number 7 times; then Developer options >
   **USB debugging** on. For Wi-Fi instead of the cable: **Wireless debugging** on, then on the Mac
   `adb pair <ip:port>` and `adb connect <ip:port>` with the values the tablet shows.

## Run

Double-click **Start Tablet Mixer.command** (or `scripts/start.sh`). It starts the bridge on port 8800 and keeps
`adb reverse tcp:8800 tcp:8800` in place for every connected tablet.

On the tablet open **http://localhost:8800** in Chrome. The first touch switches to fullscreen landscape. Chrome menu >
Add to home screen gives a fullscreen launcher.

On the Mac the same app runs at http://localhost:8800 for checking without the tablet.

The typeface is Figtree (OFL, bundled in `web/assets/fonts`), the closest free match to Live's own Ableton Sans Small.

## Develop

- Edit `web/` and reload the page; `.ts` files are served with types stripped by Node (`node:module`).
- Edit `bridge/src` and restart the bridge.
- Edit `remote-script/TabletMixer`, run `scripts/install-remote-script.sh`, then reload it in Live
  (`/live/api/reload` over OSC, or reselect TabletMixer).
- `TM_DEBUG=1 npm start` logs Live events in the bridge.
- Type check (dev only, not a dependency): `tsc -p tsconfig.json` with `typescript` and `@types/node` installed anywhere.
