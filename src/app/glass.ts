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

/**
 * Tells the glass that what lies behind it has changed in place (a new photograph under the
 * toolbar). Glass at rest keeps the picture of the page it took last, and only takes another
 * when the page tells it something moved: a scroll is how it hears that. So this sends the
 * two scroll events the kit listens for, without moving anything:
 * - on the body, which holds every glass: each one takes a new picture of what is behind it;
 * - on `beside` (the photo), which holds none of them: the rims take again what they mirror
 *   of it, once it has been still for a moment.
 */
export function refreshGlass(beside?: Element | null) {
  document.body.dispatchEvent(new Event('scroll'))
  beside?.dispatchEvent(new Event('scroll'))
}
