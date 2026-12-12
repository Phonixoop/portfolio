// Jalali (Solar Hijri) ⇄ Gregorian conversion.
//
// The arithmetic is the standard jalaali algorithm: a 33-year leap cycle with
// the historical break-points that pin each cycle to the observed Nowruz. It is
// pure integer math on Julian Day Numbers, so no Intl, no timezone surprises,
// and it works identically on server and client.

/** Years where the leap cycle's structure changes (Astronomical Society of Iran). */
const BREAKS = [
  -61, 9, 38, 199, 426, 686, 756, 818, 1111, 1181, 1210, 1635, 2060, 2097,
  2192, 2262, 2324, 2394, 2456, 3178,
] as const;

const trunc = (a: number, b: number) => Math.trunc(a / b);
const mod = (a: number, b: number) => a - trunc(a, b) * b;

export type JalaliDate = { jy: number; jm: number; jd: number };
export type GregorianDate = { gy: number; gm: number; gd: number };

type JalCal = {
  /** 0 means the year is a leap year (30 days in Esfand). */
  leap: number;
  /** Gregorian year the Jalali year starts in. */
  gy: number;
  /** March day of Farvardin the 1st. */
  march: number;
};

/** Locate a Jalali year inside the 33-year cycles. */
function jalCal(jy: number): JalCal {
  const bl = BREAKS.length;
  const gy = jy + 621;
  let leapJ = -14;
  let jp: number = BREAKS[0];
  let jump = 0;

  if (jy < jp || jy >= BREAKS[bl - 1]!) {
    throw new RangeError(`Jalali year out of range: ${jy}`);
  }

  // Find the limiting years for the Jalali year jy.
  for (let i = 1; i < bl; i += 1) {
    const jm = BREAKS[i]!;
    jump = jm - jp;
    if (jy < jm) break;
    leapJ = leapJ + trunc(jump, 33) * 8 + trunc(mod(jump, 33), 4);
    jp = jm;
  }
  let n = jy - jp;

  // Leap years from AD 621 to the start of this Jalali year.
  leapJ = leapJ + trunc(n, 33) * 8 + trunc(mod(n, 33) + 3, 4);
  if (mod(jump, 33) === 4 && jump - n === 4) leapJ += 1;

  // And the same in the Gregorian calendar, up to the year gy.
  const leapG = trunc(gy, 4) - trunc((trunc(gy, 100) + 1) * 3, 4) - 150;

  // Gregorian date of Farvardin the 1st.
  const march = 20 + leapJ - leapG;

  // How many years have passed since the last leap year.
  if (jump - n < 6) n = n - jump + trunc(jump + 4, 33) * 33;
  let leap = mod(mod(n + 1, 33) - 1, 4);
  if (leap === -1) leap = 4;

  return { leap, gy, march };
}

/** Gregorian date → Julian Day Number. */
function g2d(gy: number, gm: number, gd: number) {
  let d =
    trunc((gy + trunc(gm - 8, 6) + 100100) * 1461, 4) +
    trunc(153 * mod(gm + 9, 12) + 2, 5) +
    gd -
    34840408;
  d = d - trunc((trunc(gy + 100100 + trunc(gm - 8, 6), 100) * 3) / 4, 1) + 752;
  return d;
}

/** Julian Day Number → Gregorian date. */
function d2g(jdn: number): GregorianDate {
  let j = 4 * jdn + 139361631;
  j = j + trunc((trunc(4 * jdn + 183187720, 146097) * 3) / 4, 1) * 4 - 3908;
  const i = trunc(mod(j, 1461), 4) * 5 + 308;
  const gd = trunc(mod(i, 153), 5) + 1;
  const gm = mod(trunc(i, 153), 12) + 1;
  const gy = trunc(j, 1461) - 100100 + trunc(8 - gm, 6);
  return { gy, gm, gd };
}

/** Jalali date → Julian Day Number. */
function j2d(jy: number, jm: number, jd: number) {
  const r = jalCal(jy);
  return g2d(r.gy, 3, r.march) + (jm - 1) * 31 - trunc(jm, 7) * (jm - 7) + jd - 1;
}

/** Julian Day Number → Jalali date. */
function d2j(jdn: number): JalaliDate {
  const gy = d2g(jdn).gy;
  let jy = gy - 621;
  const r = jalCal(jy);
  let k = jdn - g2d(gy, 3, r.march);

  if (k >= 0) {
    if (k <= 185) {
      // The first six months are 31 days each.
      return { jy, jm: 1 + trunc(k, 31), jd: mod(k, 31) + 1 };
    }
    k -= 186;
  } else {
    // Still in the previous Jalali year.
    jy -= 1;
    k += 179;
    if (r.leap === 1) k += 1;
  }
  // The remaining months are 30 days each.
  return { jy, jm: 7 + trunc(k, 30), jd: mod(k, 30) + 1 };
}

export function toJalaali(gy: number, gm: number, gd: number): JalaliDate {
  return d2j(g2d(gy, gm, gd));
}

export function toGregorian(jy: number, jm: number, jd: number): GregorianDate {
  return d2g(j2d(jy, jm, jd));
}

/** Esfand has 30 days in a leap year and 29 otherwise. */
export function isJalaliLeapYear(jy: number) {
  return jalCal(jy).leap === 0;
}

export function jalaliMonthLength(jy: number, jm: number) {
  if (jm <= 6) return 31;
  if (jm <= 11) return 30;
  return isJalaliLeapYear(jy) ? 30 : 29;
}
