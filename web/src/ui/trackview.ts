// Track view: the track's strip, its devices with big on/off buttons, and faders for device parameters that
// have automation or are pinned. Parameters are pinned from "Last touched on Mac" or the parameter browser.
import { IC } from '../icons.ts';
import { attachDrag } from '../drag.ts';
import { send } from '../net.ts';
import { el, esc, norm, pretty } from '../format.ts';
import { displayValue, isHeld, param, store } from '../store.ts';
import type { ShownParam, Track } from '../protocol.ts';
import { ui } from './state.ts';
import { ariaSlider, ariaValue, makeFz, makeStrip, placeCap, selectedDevice } from './strip.ts';
import type { Fz, StripRef } from './strip.ts';
import { toast } from './panels.ts';

interface ParamRef { pid: string; fz: Fz; val: HTMLElement; li: HTMLElement; lt: HTMLElement; last: string }
let paramRefs: ParamRef[] = [];
let deviceRows: { did: string; el: HTMLElement }[] = [];

const KIND_LABEL: Record<string, string> = { audio: 'Audio track', midi: 'MIDI track', group: 'Group', return: 'Return', master: 'Main' };
const AUTO_LABEL = ['pinned', 'automated', 'overridden'];

export function trackViewSignature(): string {
  const t = store.tracks[ui.sel ?? ''];
  if (!t) return 'none';
  return [t.params.map(p => p.id + (p.pin ? 'p' : '')).join(','), ui.picker, ui.pickerDev,
    ui.pickerDev ? store.dparams.get(ui.pickerDev)?.length ?? -1 : '', store.sel?.id ?? ''].join('|');
}

export function buildTrackView(strips: StripRef[], hooks: { openDevice: (did: string) => void; closeTrack: () => void }): HTMLElement | null {
  paramRefs = [];
  deviceRows = [];
  const t = store.tracks[ui.sel ?? ''];
  if (!t) { ui.view = ui.prevView; return null; }
  const tv = el('div', 'tv');

  const hd = el('div', 'tvh');
  const back = el('button', 'tb tw', `${IC.back}<span>Mixer</span>`);
  back.addEventListener('click', hooks.closeTrack);
  hd.append(back, el('div', 'tvt', `<i style="background:${t.color}"></i><b>${esc(t.name)}</b><span>${KIND_LABEL[t.kind]}, ${t.devices.length} ${t.devices.length === 1 ? 'device' : 'devices'}</span>`));
  tv.appendChild(hd);

  const c1 = el('div', 'tvc');
  const sr = makeStrip(t, 'track', { openTrack: () => {}, openDevice: hooks.openDevice });
  strips.push(sr);
  c1.appendChild(sr.el);
  tv.appendChild(c1);

  // devices
  const c2 = el('div', 'tvd');
  c2.appendChild(el('div', 'tvlab', 'Devices and plugins'));
  const list = el('div', 'dvl scroll');
  for (const d of t.devices) {
    const row = el('div', 'dv');
    const pw = el('button', 'pw', IC.power);
    pw.setAttribute('aria-label', `Turn ${d.name} on or off`);
    pw.addEventListener('click', () => {
      const cur = store.tracks[t.id]?.devices.find(x => x.id === d.id);
      if (cur) send({ t: 'devOn', id: d.id, on: !cur.on });
    });
    const kind = d.k === 'plugin' ? 'Plugin' : d.k === 'rack' ? 'Rack' : 'Live device';
    const go = d.k === 'plugin' ? 'Window' : 'Device View';
    const nb = el('button', 'dn', `<b>${esc(d.name)}</b><small>${kind}</small><span class="go">${go}</span>`);
    nb.addEventListener('click', () => hooks.openDevice(d.id));
    row.append(pw, nb);
    list.appendChild(row);
    deviceRows.push({ did: d.id, el: row });
  }
  if (!t.devices.length) list.appendChild(el('p', 'hint', 'No devices on this track.'));
  c2.appendChild(list);
  c2.appendChild(el('p', 'tvnote', 'Tap a plugin to open its window on the computer; tap again to close it. Live devices open in Live’s Device View.'));
  tv.appendChild(c2);

  // parameters
  const c3 = el('div', 'tvp');
  const ph = el('div', 'tvph', '<div class="tvlab">Automation parameters</div>');
  const add = el('button', `bk${ui.picker ? ' on' : ' ic'}`, ui.picker ? 'Done' : `${IC.plus}<span>Parameter</span>`);
  add.addEventListener('click', () => { ui.picker = !ui.picker; ui.pickerDev = null; rebuild(); });
  ph.appendChild(add);
  c3.appendChild(ph);
  c3.appendChild(lastTouchedBar(t));
  if (ui.picker) c3.appendChild(picker(t));
  else if (t.params.length) {
    const row = el('div', 'prow');
    for (const p of t.params) row.appendChild(paramFader(p));
    c3.appendChild(row);
  } else {
    c3.appendChild(el('p', 'hint', 'No automated or pinned parameters on this track yet. Touch a parameter on the computer and tap Pin, or add one with + Parameter.'));
  }
  tv.appendChild(c3);
  return tv;
}

let rebuild: () => void = () => {};
export const setTrackViewRebuild = (fn: () => void): void => { rebuild = fn; };

function lastTouchedBar(t: Track): HTMLElement {
  const sel = store.sel;
  const bar = el('div', 'ltb');
  if (!sel || !sel.dev) {
    bar.innerHTML = '<span>Touch a device parameter on the computer to pin it here.</span>';
    return bar;
  }
  const shown = store.tracks[sel.track ?? '']?.params.find(p => p.id === sel.id);
  bar.innerHTML = `<span>Last touched on Mac: <b>${esc(sel.trackName ?? '')}, ${esc(sel.devName ?? '')}: ${esc(sel.name)}</b></span>`;
  const pin = el('button', 'bk', shown ? (shown.pin ? 'Pinned' : 'Automated') : 'Pin');
  pin.disabled = Boolean(shown);
  pin.addEventListener('click', () => {
    send({ t: 'pin', id: sel.id, on: true });
    toast(`Pinned ${sel.devName}: ${sel.name}${sel.track !== t.id ? ` on ${sel.trackName}` : ''}`);
  });
  bar.appendChild(pin);
  return bar;
}

function picker(t: Track): HTMLElement {
  const w = el('div', 'pick scroll');
  if (!t.devices.length) { w.appendChild(el('p', 'hint', 'This track has no devices.')); return w; }
  const devs = el('div', 'pl');
  for (const d of t.devices) {
    const b = el('button', ui.pickerDev === d.id ? 'on' : '', esc(d.name));
    b.addEventListener('click', () => {
      ui.pickerDev = d.id;
      if (!store.dparams.has(d.id)) send({ t: 'dparams', id: d.id });
      rebuild();
    });
    devs.appendChild(b);
  }
  w.append(el('h5', '', 'Device'), devs);
  if (ui.pickerDev) {
    const list = store.dparams.get(ui.pickerDev);
    const dev = t.devices.find(d => d.id === ui.pickerDev);
    w.appendChild(el('h5', '', `${esc(dev?.name ?? '')} parameters`));
    if (!list) w.appendChild(el('p', 'hint', 'Loading parameters…'));
    else {
      const pl = el('div', 'pl');
      for (const item of list) {
        const shown = t.params.find(p => p.id === item.id);
        const b = el('button', shown ? 'on' : '', esc(item.name));
        b.addEventListener('click', () => {
          if (shown && !shown.pin) { toast(`${item.name} has automation, so it stays on the tablet.`); return; }
          send({ t: 'pin', id: item.id, on: !shown });
        });
        pl.appendChild(b);
      }
      w.appendChild(pl);
    }
  }
  return w;
}

function paramFader(p: ShownParam): HTMLElement {
  const col = el('div', 'prm');
  const fz = makeFz(false, 'none');
  const val = el('div', 'val');
  const lab = el('div', 'plab', `<small>${esc(p.devName)}</small><b>${esc(p.name)}</b><span><i></i><em></em></span>`);
  if (p.pin) {
    const x = el('button', 'unp', IC.close);
    x.setAttribute('aria-label', `Unpin ${p.name}`);
    x.addEventListener('click', () => send({ t: 'pin', id: p.id, on: false }));
    lab.appendChild(x);
  }
  col.append(fz.zone, val, lab);
  ariaSlider(fz.zone, `${p.devName} ${p.name}`, true);
  attachDrag(fz.zone, { axis: 'y', len: () => fz.travel, centerEl: fz.trk, paramId: () => p.id, doubleTapDefault: true });
  paramRefs.push({ pid: p.id, fz, val, li: lab.querySelector('span i') as HTMLElement, lt: lab.querySelector('em') as HTMLElement, last: '' });
  return col;
}

export function drawTrackView(writing: boolean): void {
  for (const r of paramRefs) {
    const p = param(r.pid);
    if (!p) continue;
    placeCap(r.fz, norm(p, displayValue(p)));
    const key = `${p.s}|${p.a}|${isHeld(p.id) && writing}`;
    if (key === r.last) continue;
    r.last = key;
    r.val.textContent = pretty(p.s);
    ariaValue(r.fz.zone, norm(p, p.v), pretty(p.s));
    r.fz.led.className = `led a${p.a}`;
    r.li.className = `led a${p.a}`;
    r.lt.textContent = AUTO_LABEL[p.a] ?? '';
    r.fz.cap.className = isHeld(p.id) && writing ? 'cap w' : 'cap';
  }
  const t = store.tracks[ui.sel ?? ''];
  if (!t) return;
  for (const row of deviceRows) {
    const d = t.devices.find(x => x.id === row.did);
    if (!d) continue;
    const cls = `dv ${d.on ? 'on' : 'off'}${selectedDevice === d.id ? ' sel' : ''}`;
    if (row.el.className !== cls) { row.el.className = cls; row.el.firstElementChild?.setAttribute('aria-pressed', String(d.on)); }
  }
}
