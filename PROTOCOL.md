# Protocol

Three parts, two links:

```
Ableton Live ── TabletMixer Remote Script ──OSC/UDP 11020↔11021── bridge (Node) ──WebSocket /ws on :8800── tablet
```

The bridge ↔ tablet message types live in `web/src/protocol.ts`, shared by both sides.

## Principles

- **Live is the source of truth.** The tablet shows only values Live reported. The one exception is a parameter
  under a finger: the tablet shows its local value until 250 ms after release, so the fader never jumps back on a
  late echo.
- **Full snapshot on (re)connect, then deltas.** On every Live connection the bridge requests `/tm/sync` and sends
  tablets a `hello`.
- **Stable ids** come from Live's objects (`T…` track, `D…` device, `P…` parameter). They survive reordering and
  grouping, not a Live restart, so pinned parameters and custom layers are stored by name inside the set.
- **A gesture is touch, move…, release.** The tablet sends `touch` only on the first movement (a tap never creates
  an empty undo step) and throttles moves to 60 messages per second per parameter.
- **A gesture always ends.** Lift, `pointercancel`, lost capture, a dropped tablet link (the bridge releases that
  client's touches) and a dropped bridge (the Remote Script releases everything after 2.5 s without a heartbeat and
  closes the undo step).
- **One undo step per gesture.** The Remote Script opens `song.begin_undo_step()` on the first touch and closes it
  150 ms after the last finger lifts, or at once when another change arrives from the tablet (button, transport,
  next gesture). Closed in the same tick as its changes, Live folds a quick gesture into the next undo step. Each parameter also gets `begin_gesture` / `end_gesture` (touch behavior when recording).
- **Meters** are a separate stream (`m`, about 25 per second, changed values only).

## Bridge → tablet (`ToTablet`)

| `t` | Payload | When |
|---|---|---|
| `hello` | `live`, `song`, `layout`, `tracks`, `pos`, `sel`, `history`, `taper`, `layers` | on connect and after every sync with Live |
| `live` | `connected` | Live lost or found |
| `song` | partial `Song` | transport or undo state changed |
| `track` | whole `Track` | name, color, devices, mute/solo/arm or shown parameters changed |
| `layout` | track, return and main order | a track was added, deleted or moved |
| `v` | `id`, `v`, `s` (Live's value text) | watched parameter changed |
| `a` | `id`, `a` (0 none, 1 automated, 2 overridden) | automation state changed |
| `m` | `{ trackId: [l, r] }` | meters |
| `pos` | `b` (beats) | song position changed |
| `sel` | last touched parameter on the computer | a parameter was touched in Live or a plugin window |
| `dparams` | parameter list of a device | answer to `dparams` |
| `history` | whole history (up to 200 entries); `kind: 'undo'` entries note an Undo/Redo and what it changed | new entry |
| `layers` | custom layers | a layer was saved |
| `toast` | short text | plugin window opened, Device View shown, Undo/Redo with what changed |
| `pong` | `ts` | answer to `ping` |

`taper` holds Live's value texts for volume and send at 101 evenly spaced points; the tablet places dB marks exactly
where Live has them.

## Tablet → bridge (`ToBridge`)

| `t` | Fields | Effect |
|---|---|---|
| `touch` / `move` / `release` | `id`, (`v`) | gesture on a parameter |
| `default` | `id` | double tap: Live's default value (one gesture, one history entry) |
| `track` | `id`, `prop` (`mute`, `solo`, `arm`, `fold`), `v` | strip buttons; the activator is inverted `mute`; `fold` sets a group's `fold_state` in Live (no history entry) |
| `devOn` | `id`, `on` | the device's "Device On" parameter |
| `devOpen` | `id` | selects the device, shows Device View; for plugins toggles `is_editor_open` (a second tap closes the window) |
| `dparams` | `id` | requests a device's parameter list |
| `pin` | `id`, `on` | pins or unpins a parameter (stored on the track in the set) |
| `transport` | `action` | play, stop (second press: back to start), rec, overdub, autoArm, reenable, loop, metro, undo, redo |
| `revert` | `n` | restores a history entry (not recorded automation) |
| `layers` | `layers` | stores custom layers in the set |
| `ping` | `ts` | heartbeat every second; no `pong` for 2.5 s means the link is lost |

## Bridge ↔ Remote Script (OSC)

The bridge sends to `127.0.0.1:11020`; the Remote Script answers on `11021`. Events from Live arrive as `/tm/ev`
with one JSON string (`e`: `song`, `track`, `layout`, `v`, `a`, `m`, `pos`, `sel`, `dparams`, `taper`, `data`,
`sync_end`).

| Address | Arguments |
|---|---|
| `/tm/ping` | token; answered on `/tm/ping`. Heartbeat every 500 ms |
| `/tm/sync` | resend the whole set |
| `/tm/p/set`, `/tm/p/touch`, `/tm/p/release`, `/tm/p/default`, `/tm/p/re_enable` | parameter id (+ value) |
| `/tm/t/set` | track id, property, 0/1 |
| `/tm/d/on`, `/tm/d/open`, `/tm/d/params` | device id (+ 0/1) |
| `/tm/pin` | parameter id, 0/1 |
| `/tm/data/layers` | layers JSON |
| `/tm/song/call` | method (`start_playing`, `undo`, `re_enable_automation`, …) |
| `/tm/song/set` | property, value |
| `/tm/debug/*`, `/tm/device/*`, `/tm/param/*`, `/tm/set/summary` | phase 0 probes |

The Remote Script processes OSC from a `Live.Base.Timer` every 5 ms (measured 4–5 ms median latency, 11 ms max, against about 100 ms on Live's own control surface tick).
