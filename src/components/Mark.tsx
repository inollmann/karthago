/*
 * Karthago mark: the round naval harbour (Kothon) with the K.
 * Uses the reduced-detail icon (public/brand/karthago-icon-small.svg), which
 * reads better at small sizes. It is applied as a CSS mask over
 * `currentColor`, so the mark follows the text colour in dark and light mode.
 */
export function Mark({ size = 28 }: { size?: number }) {
  return <span className="mark" style={{ width: size, height: size }} aria-hidden="true" />;
}
