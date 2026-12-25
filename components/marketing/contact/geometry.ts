/* Where things are in the pictures, in thousandths of the stage. Measured from the 3D scene they were made in. */

/** Left, top, width and height of each cut-out layer. */
export const BOX = {
  cap: [440.71, 543.57, 202.86, 145.0],
  down: [187.86, 264.29, 617.86, 332.14],
  up: [182.14, 79.29, 620.71, 517.14],
  platen: [105.0, 342.86, 732.14, 83.57],
  bail: [235.0, 351.43, 529.29, 20.71],
  strike: [492.86, 367.14, 13.57, 87.14],
  pressed: [185.71, 604.29, 628.57, 281.43],
} as const

/** Corners of the square the finger wheel sits in. */
export const DIAL = [[356.44, 488.48], [643.56, 488.48], [649.5, 778.94], [350.5, 778.94]] as const
/** Corners of the paper above the roller. */
export const PAPER = [[290.88, 83.04], [709.12, 83.04], [702.3, 381.47], [297.7, 381.47]] as const
/** How wide one unit of the scene is at the roller. */
export const UNIT = 70.44

export const KEY_ROWS = ["QWERTYUIOP", "ASDFGHJKL", "ZXCVBNM."] as const
/** The middle of each key, row by row, then the space bar. */
export const KEYS = [[231.05, 648.99], [290.82, 648.99], [350.58, 648.99], [410.35, 648.99], [470.12, 648.99], [529.88, 648.99], [589.65, 648.99], [649.42, 648.99], [709.18, 648.99], [768.95, 648.99], [252.11, 712.65], [314.08, 712.65], [376.06, 712.65], [438.03, 712.65], [500.0, 712.65], [561.97, 712.65], [623.94, 712.65], [685.92, 712.65], [747.89, 712.65], [274.79, 781.19], [339.13, 781.19], [403.48, 781.19], [467.83, 781.19], [532.17, 781.19], [596.52, 781.19], [660.87, 781.19], [725.21, 781.19], [500.0, 840.78]] as const
