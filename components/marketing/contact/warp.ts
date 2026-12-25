type Point = readonly [number, number]

/**
 * The CSS transform that lays a flat box, `width` by `height`, onto four corners
 * in a picture: top left, top right, bottom right, bottom left. The box needs
 * `transform-origin: 0 0`.
 */
export function warp(width: number, height: number, [a, b, c, d]: readonly Point[]) {
  const [dx1, dy1, dx2, dy2] = [b[0] - c[0], b[1] - c[1], d[0] - c[0], d[1] - c[1]]
  const [dx3, dy3] = [a[0] - b[0] + c[0] - d[0], a[1] - b[1] + c[1] - d[1]]
  const by = dx1 * dy2 - dx2 * dy1
  const g = (dx3 * dy2 - dx2 * dy3) / by
  const h = (dx1 * dy3 - dx3 * dy1) / by
  const matrix = [
    (b[0] - a[0] + g * b[0]) / width,
    (b[1] - a[1] + g * b[1]) / width,
    0,
    g / width,
    (d[0] - a[0] + h * d[0]) / height,
    (d[1] - a[1] + h * d[1]) / height,
    0,
    h / height,
    0,
    0,
    1,
    0,
    a[0],
    a[1],
    0,
    1,
  ]
  return `matrix3d(${matrix.map((n) => +n.toFixed(9)).join(",")})`
}
