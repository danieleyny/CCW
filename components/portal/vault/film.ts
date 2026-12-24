/** The two short films over the wall, and where the name plate is in each door frame. */
export interface Sprite {
  src: string
  width: number
  height: number
  columns: number
  frames: number
}

export const SPRITES = {
  key: { src: "/portal/vault/key.webp", width: 440, height: 562, columns: 6, frames: 22 },
  door: { src: "/portal/vault/door.webp", width: 835, height: 635, columns: 5, frames: 22 },
} satisfies Record<string, Sprite>

type Point = [number, number]
/** The name plate at rest, as shares of the picture. Matches .name in vault.module.css. */
const REST = { x: 0.3575, y: 0.4612, w: 0.1972, h: 0.0523 }

/**
 * The CSS transform that lays the flat name plate onto its four corners in the
 * picture (top left, top right, bottom right, bottom left, as shares of the picture).
 */
export function quad(target: number[][], wide: number, high: number): string {
  const w = REST.w * wide
  const h = REST.h * high
  const [p0, p1, p2, p3] = target.map(([x, y]): Point => [x * wide - REST.x * wide, y * high - REST.y * high])
  const dx = p0[0] - p1[0] + p2[0] - p3[0]
  const dy = p0[1] - p1[1] + p2[1] - p3[1]
  const [ax, ay, bx, by] = [p1[0] - p2[0], p1[1] - p2[1], p3[0] - p2[0], p3[1] - p2[1]]
  const det = ax * by - bx * ay
  const g = (dx * by - bx * dy) / det
  const k = (ax * dy - dx * ay) / det
  const m = [
    (p1[0] - p0[0] + g * p1[0]) / w, (p1[1] - p0[1] + g * p1[1]) / w, 0, g / w,
    (p3[0] - p0[0] + k * p3[0]) / h, (p3[1] - p0[1] + k * p3[1]) / h, 0, k / h,
    0, 0, 1, 0,
    p0[0], p0[1], 0, 1,
  ]
  return `matrix3d(${m.map((n) => n.toFixed(6)).join()})`
}

/** One set of corners per door frame, measured from the 3D scene. */
export const corners: number[][][] = [
  [[0.3575, 0.4613], [0.5547, 0.4611], [0.5546, 0.5133], [0.3577, 0.5138]],
  [[0.3563, 0.4614], [0.5547, 0.4616], [0.5547, 0.5144], [0.3564, 0.5141]],
  [[0.3542, 0.4616], [0.5521, 0.4621], [0.552, 0.5156], [0.3544, 0.5145]],
  [[0.3511, 0.4617], [0.5461, 0.4626], [0.5461, 0.5169], [0.3513, 0.5148]],
  [[0.3469, 0.4619], [0.5363, 0.4632], [0.5363, 0.5182], [0.3471, 0.5152]],
  [[0.3416, 0.462], [0.5223, 0.4638], [0.5223, 0.5196], [0.3418, 0.5155]],
  [[0.3352, 0.4622], [0.5041, 0.4644], [0.5041, 0.5209], [0.3354, 0.5159]],
  [[0.3279, 0.4623], [0.4817, 0.465], [0.4817, 0.5222], [0.3281, 0.5162]],
  [[0.3197, 0.4625], [0.4555, 0.4655], [0.4556, 0.5234], [0.3199, 0.5165]],
  [[0.311, 0.4626], [0.4264, 0.4659], [0.4264, 0.5244], [0.3112, 0.5167]],
  [[0.3019, 0.4626], [0.395, 0.4663], [0.3952, 0.5253], [0.3021, 0.5169]],
  [[0.2928, 0.4627], [0.3626, 0.4666], [0.3627, 0.526], [0.293, 0.5171]],
  [[0.2838, 0.4627], [0.3301, 0.4668], [0.3303, 0.5265], [0.284, 0.5171]],
  [[0.2752, 0.4628], [0.2986, 0.467], [0.2988, 0.5268], [0.2755, 0.5172]],
  [[0.2673, 0.4628], [0.2691, 0.4671], [0.2693, 0.527], [0.2675, 0.5172]],
  [[0.2602, 0.4628], [0.2423, 0.4671], [0.2426, 0.5271], [0.2604, 0.5172]],
  [[0.254, 0.4628], [0.2189, 0.4671], [0.2192, 0.527], [0.2542, 0.5172]],
  [[0.2488, 0.4627], [0.1993, 0.467], [0.1996, 0.5269], [0.249, 0.5171]],
  [[0.2447, 0.4627], [0.1837, 0.467], [0.1841, 0.5268], [0.245, 0.5171]],
  [[0.2417, 0.4627], [0.1724, 0.4669], [0.1728, 0.5267], [0.242, 0.5171]],
  [[0.2399, 0.4627], [0.1656, 0.4669], [0.166, 0.5266], [0.2402, 0.517]],
  [[0.2393, 0.4627], [0.1633, 0.4669], [0.1637, 0.5266], [0.2396, 0.517]],
]
