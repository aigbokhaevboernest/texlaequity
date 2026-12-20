// One easing curve for every scroll-reveal on the site, so sections move the
// same way instead of each picking its own speed and curve.
export const EASE = [0.22, 1, 0.36, 1] as const;
// Start revealing slightly before the block is fully on screen, so nothing
// pops in late after the user has already scrolled to it.
export const REVEAL_VIEWPORT = { once: true, margin: "0px 0px -60px 0px" } as const;
