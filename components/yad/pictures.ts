/**
 * The seventeen pictures behind the YAD questions.
 *
 * Each image in /public/yad is four paper layers packed two by two. Red holds
 * the distance to the paper's edge, green the lit windows, blue the drawn
 * detail. They store shapes, not pictures: never resize or recompress them.
 * Colors live here, so a picture can be re-lit without new artwork.
 */

/** What moves in a picture. The shader reads the same bits. */
export const SUN = 1
export const WATER = 2
export const SWAY = 4
export const STARS = 8
export const SWING = 16
export const LAMPS = 32
export const RANGE = 64
export const GOLD = 256
export const BEAM = 1024

export interface Picture {
  /**
   * How deep in the journey. Going deeper flies in; going shallower flies out.
   * About YAD sits deeper than every question, so opening it always flies in.
   */
  depth: number
  motion: number
  /** Paper colors and drawn detail, front layer to back. */
  paper: readonly string[]
  detail: readonly string[]
  /** Sky, top then bottom. */
  sky: readonly [string, string]
  glow: number
  /** Artwork file, when it is not the picture's own name. */
  file?: string
}

/** The detail a visitor flies through: [0 round / 1 square, x, y, half width, half height, layer]. */
export type Way = readonly [number, number, number, number, number, number]

const HOME = {
  depth: 2,
  motion: SWAY | STARS,
  sky: ["#1C2F68", "#B98FA6"],
  glow: 0.42,
} as const
const ROOM = {
  depth: 3,
  motion: SWING | LAMPS,
  paper: ["#14254A", "#2B4684", "#1D3467", "#6E8AC8"],
  detail: ["#3A5594", "#6C88C8", "#1D3467", "#F5EAD3"],
  sky: ["#6F86C4", "#E8B78E"],
  glow: 0.3,
} as const
const MAP = {
  motion: GOLD,
  paper: ["#101D40", "#E2B25B", "#3A5698", "#8FA6DA"],
  detail: ["#C99A4C", "#E2B25B", "#F3E6CC", "#7189C4"],
  sky: ["#8FA6DA", "#8FA6DA"],
  glow: 0.15,
  file: "map",
} as const

export const PICTURES = {
  start: {
    depth: 0,
    motion: SUN,
    paper: ["#14254A", "#38538F", "#6D82BC", "#C9B9C4"],
    detail: ["#2A4075", "#5A77B8", "#8798CC", "#C9B9C4"],
    sky: ["#2F4588", "#DB9C72"],
    glow: 0.42,
  },
  where: {
    depth: 1,
    motion: WATER | STARS,
    paper: ["#14254A", "#34508F", "#5A73B4", "#B6A9C2"],
    detail: ["#2C447E", "#5673B8", "#7F95CC", "#B6A9C2"],
    sky: ["#2A4084", "#D49A86"],
    glow: 0.4,
  },
  home_nyc: {
    ...HOME,
    paper: ["#111F42", "#84596B", "#3E579A", "#6674AE"],
    detail: ["#263C6E", "#AA8088", "#5870B2", "#6674AE"],
  },
  home_nj: {
    ...HOME,
    paper: ["#111F42", "#4C7391", "#38508F", "#6674AE"],
    detail: ["#263C6E", "#D9D3CB", "#5870B2", "#6674AE"],
  },
  home_both: {
    ...HOME,
    paper: ["#111F42", "#6A6186", "#3A5294", "#6674AE"],
    detail: ["#263C6E", "#A8A0BC", "#5870B2", "#6674AE"],
  },
  need_nyc: ROOM,
  need_nj: ROOM,
  need_both: ROOM,
  group: {
    depth: 4,
    motion: SWING | RANGE,
    paper: ["#0F1C3C", "#213C78", "#F6EDDA", "#5470B4"],
    detail: ["#24386A", "#3F5EA6", "#1F3A78", "#6A86C6"],
    sky: ["#5470B4", "#5470B4"],
    glow: 0.22,
  },
  map: { ...MAP, depth: 5 },
  manhattan: {
    depth: 6,
    motion: SUN | WATER,
    paper: ["#14254A", "#2F6A72", "#5B72B0", "#D8B4A8"],
    detail: ["#2C447E", "#55959A", "#8093C8", "#D8B4A8"],
    sky: ["#3B4F92", "#F0AE78"],
    glow: 0.42,
  },
  brooklyn: {
    depth: 6,
    motion: SUN | WATER,
    paper: ["#14254A", "#7A5560", "#5B72B0", "#D8B4A8"],
    detail: ["#2C447E", "#A07C82", "#7E90C4", "#D8B4A8"],
    sky: ["#3B4F92", "#F0AE78"],
    glow: 0.42,
  },
  shore: {
    depth: 6,
    motion: SUN | BEAM,
    paper: ["#14254A", "#A85D50", "#4A78A4", "#D8B4A8"],
    detail: ["#2C447E", "#F3E3CC", "#86AECB", "#D8B4A8"],
    sky: ["#3B4F92", "#F0AE78"],
    glow: 0.42,
  },
  door: {
    depth: 6,
    motion: SWAY,
    paper: ["#111F42", "#4A639F", "#3E579A", "#6674AE"],
    detail: ["#263C6E", "#C9D0E6", "#5870B2", "#6674AE"],
    sky: ["#1C2F68", "#B98FA6"],
    glow: 0.45,
  },
  inside: {
    depth: 7,
    motion: SUN,
    paper: ["#111F42", "#2F6A72", "#1D3467", "#7D8FC6"],
    detail: ["#33497E", "#5A9A9C", "#1D3467", "#F5EAD3"],
    sky: ["#6C7EBE", "#F0AE78"],
    glow: 0.36,
  },
  academy: {
    depth: 20,
    motion: SWING | RANGE,
    paper: ["#0F1C3C", "#2A477F", "#F0E6D2", "#5470B4"],
    detail: ["#33497E", "#7F9BD6", "#1F3A78", "#6380C0"],
    sky: ["#5470B4", "#5470B4"],
    glow: 0.22,
  },
  gear: {
    depth: 21,
    motion: RANGE,
    paper: ["#0F1C3C", "#B06A4C", "#C9CCDA", "#5470B4"],
    detail: ["#4A64A0", "#E9B98C", "#1F3A78", "#6380C0"],
    sky: ["#5470B4", "#5470B4"],
    glow: 0.22,
  },
  map_ab: { ...MAP, depth: 22 },
} satisfies Record<string, Picture>

export type PictureName = keyof typeof PICTURES

export const picture = (name: PictureName): Picture => PICTURES[name]
export const pictureFile = (name: PictureName) => picture(name).file ?? name

/** Where each picture can be entered, measured from the artwork. */
export const WAYS: Partial<Record<PictureName, Record<string, Way>>> = {
  start: { def: [0, 0, -0.02, 0.3, 0.3, 4] },
  where: {
    nyc: [1, 0.245, -0.5, 0.045, 0.04, 2],
    nj: [1, -0.3, -0.485, 0.045, 0.04, 2],
    both: [1, 0, -0.2361, 0.0252, 0.0287, 0],
  },
  home_nyc: { in: [1, 0, -0.1435, 0.0629, 0.0878, 1], out: [1, 0.3194, -0.631, 0.0403, 0.0264, 0] },
  home_nj: { in: [1, 0, -0.195, 0.0615, 0.105, 1], out: [1, 0.3394, -0.631, 0.0403, 0.0264, 0] },
  home_both: {
    nyc: [1, -0.52, -0.1827, 0.0629, 0.0796, 1],
    nj: [1, 0.5, -0.2, 0.06, 0.1, 1],
    out: [1, -0.0832, -0.6256, 0.0416, 0.0272, 0],
  },
  need_nyc: { def: [0, 0.75, 0.1, 0.105, 0.105, 3], renew: [1, 0.04, 0.19, 0.27, 0.175, 3] },
  need_nj: { def: [0, 0.75, 0.1, 0.105, 0.105, 3], renew: [1, 0.04, 0.19, 0.27, 0.175, 3] },
  need_both: { def: [0, 0.75, 0.1, 0.105, 0.105, 3], renew: [1, 0.04, 0.19, 0.27, 0.175, 3] },
  group: { def: [0, 0, 0.12, 0.0564, 0.0564, 2] },
  map: {
    yours: [0, -0.56, 0.7135, 0.0673, 0.0673, 1],
    fidi: [0, 0.03, 0.4135, 0.0673, 0.0673, 1],
    midwood: [0, 0.42, 0.1935, 0.0673, 0.0673, 1],
    longbranch: [0, -0.27, -0.2865, 0.0673, 0.0673, 1],
  },
  door: { def: [1, 0, -0.115, 0.115, 0.165, 1] },
  academy: { def: [0, 0.83, 0.44, 0.0269, 0.0269, 2] },
  gear: { def: [1, 0.445, -0.431, 0.105, 0.075, 1] },
  map_ab: {
    yours: [0, -0.56, 0.7135, 0.0673, 0.0673, 1],
    fidi: [0, 0.03, 0.4135, 0.0673, 0.0673, 1],
    midwood: [0, 0.42, 0.1935, 0.0673, 0.0673, 1],
    longbranch: [0, -0.27, -0.2865, 0.0673, 0.0673, 1],
  },
}

/** The plate above the front door, where their house number appears. */
export const DOOR_PLATE = [0, 0.1975] as const
