// What the tablet is showing; never sent to Live (custom layers are, through the bridge).
export type View = 'mixer' | 'sends' | 'track';

/** Custom layers are keyed by name with this prefix, so a layer called "Tracks" never collides with a built-in one. */
export const CUSTOM_LAYER = 'L:';

export const ui = {
  layer: 'tracks' as string,   // 'tracks' | 'groups' | 'returns' | CUSTOM_LAYER + custom layer name
  view: 'mixer' as View,
  prevView: 'mixer' as Exclude<View, 'track'>,
  send: 0,
  sel: null as string | null,  // track shown in the track view
  scroll: 0,
  picker: false,
  pickerDev: null as string | null,
  drawer: false,
};
