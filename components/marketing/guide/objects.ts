/* Colors and places measured from the pictures of the objects, so the page around them matches. */

export type GuideKey = "cost" | "timeline" | "requirements" | "disqualifiers" | "premises"

type Look = {
  /** The color under the object, where the words sit. */
  floor: string
  /** The backdrop at the picture's edge, from top to bottom. */
  wall: string
  /** Where the two price tabs of the cash register are. */
  tabs?: { matrix: string }[]
  /** The falling sand, and where it lands. */
  stream?: string
  pile?: [number, number]
}

export const LOOKS: Record<GuideKey, Look> = {
  cost: {
    floor: "#e2c2b0",
    wall: "linear-gradient(#b07f63 calc(var(--top) + var(--h) * 0.02), #b18065 calc(var(--top) + var(--h) * 0.12), #b38267 calc(var(--top) + var(--h) * 0.22), #b6856a calc(var(--top) + var(--h) * 0.32), #bd8d74 calc(var(--top) + var(--h) * 0.42), #cda48e calc(var(--top) + var(--h) * 0.54), #dab6a3 calc(var(--top) + var(--h) * 0.68), #dfbdab calc(var(--top) + var(--h) * 0.82), #e2c2b0 calc(var(--top) + var(--h) * 0.96))",
    tabs: [{ matrix: "0.775 -0.03025 0.01698 0.7703 403.6 239.4" }, { matrix: "0.7426 -0.02923 -0.01226 0.7549 573.6 232.8" }],
  },
  timeline: {
    floor: "#b9c8d4",
    wall: "linear-gradient(#6c889e calc(var(--top) + var(--h) * 0.02), #6d899f calc(var(--top) + var(--h) * 0.12), #6e8a9f calc(var(--top) + var(--h) * 0.22), #708ba0 calc(var(--top) + var(--h) * 0.32), #718ca2 calc(var(--top) + var(--h) * 0.42), #7590a5 calc(var(--top) + var(--h) * 0.54), #99aebf calc(var(--top) + var(--h) * 0.68), #b2c3d0 calc(var(--top) + var(--h) * 0.82), #b9c8d4 calc(var(--top) + var(--h) * 0.96))",
    stream: "M500.0 427.4L500.0 540.3",
    pile: [500.0, 540.3],
  },
  requirements: {
    floor: "#ded6cb",
    wall: "linear-gradient(#afa190 calc(var(--top) + var(--h) * 0.02), #afa291 calc(var(--top) + var(--h) * 0.12), #b0a392 calc(var(--top) + var(--h) * 0.22), #b2a594 calc(var(--top) + var(--h) * 0.32), #b8ab9a calc(var(--top) + var(--h) * 0.42), #c5baac calc(var(--top) + var(--h) * 0.54), #d4cbbf calc(var(--top) + var(--h) * 0.68), #dbd2c7 calc(var(--top) + var(--h) * 0.82), #ded6cb calc(var(--top) + var(--h) * 0.96))",
  },
  disqualifiers: {
    floor: "#beabb9",
    wall: "linear-gradient(#796276 calc(var(--top) + var(--h) * 0.02), #7b6478 calc(var(--top) + var(--h) * 0.12), #7d667a calc(var(--top) + var(--h) * 0.22), #856d82 calc(var(--top) + var(--h) * 0.32), #937c90 calc(var(--top) + var(--h) * 0.42), #a28d9f calc(var(--top) + var(--h) * 0.54), #b19dae calc(var(--top) + var(--h) * 0.68), #b7a3b2 calc(var(--top) + var(--h) * 0.82), #beabb9 calc(var(--top) + var(--h) * 0.96))",
  },
  premises: {
    floor: "#adbec2",
    wall: "linear-gradient(#5b757e calc(var(--top) + var(--h) * 0.02), #5d777f calc(var(--top) + var(--h) * 0.12), #5e7880 calc(var(--top) + var(--h) * 0.22), #607981 calc(var(--top) + var(--h) * 0.32), #617a83 calc(var(--top) + var(--h) * 0.42), #637d85 calc(var(--top) + var(--h) * 0.54), #899fa6 calc(var(--top) + var(--h) * 0.68), #a6b8bd calc(var(--top) + var(--h) * 0.82), #adbec2 calc(var(--top) + var(--h) * 0.96))",
  },
}
