# TabletMixer Remote Script

Fork of [AbletonOSC](https://github.com/ideoforms/AbletonOSC) (MIT, see LICENSE.md),
upstream commit `0ca68214bd62c9b5cb641ca34006cfd70ba94430` (2025-11-19).

Changes from upstream:
- `abletonosc/tablet.py`: `/tm/*` handlers for the tablet mixer (gestures, automation state,
  selected parameter, device selection, introspection).
- Ports 11020 (listen) / 11021 (reply) instead of 11000 / 11001.
- `TabletHandler` registered in `manager.py`.

Install with `scripts/install-remote-script.sh`, then pick **TabletMixer** as a Control Surface
in Live: Settings > Link, Tempo & MIDI.
