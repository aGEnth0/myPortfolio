// How see-through the site's glass is, in one place. Each value is the kit's `tint`:
// how much of the glass's own tone covers what is behind it (0 = fully clear, 1 = opaque).
// The kit's default is 0.6; the site keeps its glass much clearer so the photographs show through.
export const TINT = {
  /** Buttons that stand on a photograph (home, the next-series card): nearly clear. */
  overPhoto: 0.1,
  /** Controls in the header and the viewer's toolbar, which photos scroll or sit under. */
  chrome: 0.18,
  /** Toasts carry text, so they keep a little more tone to stay readable. */
  surface: 0.4,
} as const
