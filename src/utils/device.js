/** Cosmic Galaxy is a keyboard-first desktop experience. */
export function isDesktopDevice() {
  if (typeof window === 'undefined') return true;
  const coarse = window.matchMedia('(hover: none) and (pointer: coarse)').matches;
  const narrow = window.innerWidth < 760;
  return !coarse && !narrow;
}
