/** European sections used as a discrete catalog. Units: cm, cm², cm⁴, cm³. */

export type Section = {
  name: string;
  /** Depth, mm */
  h: number;
  /** Area, mm² */
  a: number;
  /** Strong-axis inertia, mm⁴ */
  ix: number;
  /** Weak-axis inertia, mm⁴ */
  iy: number;
  /** Plastic modulus, strong axis, mm³ */
  zx: number;
  /** Mass, kg/m */
  kg: number;
};

function sec(name: string, h: number, aCm: number, ixCm: number, iyCm: number, zxCm: number): Section {
  return {
    name,
    h,
    a: aCm * 100,
    ix: ixCm * 1e4,
    iy: iyCm * 1e4,
    zx: zxCm * 1000,
    kg: aCm * 0.785,
  };
}

/** Beams, light → heavy. */
export const BEAMS: Section[] = [
  sec("IPE200", 200, 28.5, 1943, 142, 221),
  sec("IPE220", 220, 33.4, 2772, 205, 285),
  sec("IPE240", 240, 39.1, 3892, 284, 367),
  sec("IPE270", 270, 45.9, 5790, 420, 484),
  sec("IPE300", 300, 53.8, 8356, 604, 628),
  sec("IPE330", 330, 62.6, 11770, 788, 804),
  sec("IPE360", 360, 72.7, 16270, 1043, 1019),
  sec("IPE400", 400, 84.5, 23130, 1318, 1307),
  sec("IPE450", 450, 98.8, 33740, 1676, 1702),
  sec("IPE500", 500, 115.5, 48200, 2142, 2194),
  sec("IPE550", 550, 134.4, 67120, 2668, 2787),
  sec("IPE600", 600, 156, 92080, 3387, 3512),
];

/** Columns (HEB / IPB), light → heavy. Index order is the constructability order. */
export const COLUMNS: Section[] = [
  sec("HEB160", 160, 54.3, 2492, 889, 354),
  sec("HEB180", 180, 65.3, 3831, 1363, 481),
  sec("HEB200", 200, 78.1, 5696, 2003, 643),
  sec("HEB220", 220, 91, 8091, 2843, 827),
  sec("HEB240", 240, 106, 11260, 3923, 1053),
  sec("HEB260", 260, 118.4, 14920, 5135, 1283),
  sec("HEB280", 280, 131.4, 19270, 6595, 1534),
  sec("HEB300", 300, 149.1, 25170, 8563, 1869),
  sec("HEB320", 320, 161.3, 30820, 9239, 2149),
  sec("HEB340", 340, 170.9, 36660, 9690, 2408),
  sec("HEB360", 360, 180.6, 43190, 10140, 2683),
  sec("HEB400", 400, 197.8, 57680, 10820, 3232),
  sec("HEB450", 450, 218, 79890, 11720, 3982),
  sec("HEB500", 500, 238.6, 107200, 12620, 4815),
  sec("HEB550", 550, 254.1, 136700, 13070, 5590),
  sec("HEB600", 600, 270, 171000, 13530, 6425),
  sec("HEB700", 700, 306.4, 256900, 14440, 8327),
  sec("HEB800", 800, 334.2, 359100, 14900, 10220),
  sec("HEB900", 900, 371.3, 494100, 15810, 12580),
  sec("HEB1000", 1000, 400, 644700, 16270, 14850),
];
