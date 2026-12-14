export const NO_DATA_LABEL = '집계 없음';

export function fmtK(val: number): string {
  if (Math.abs(val) >= 1000) return `${(val / 1000).toFixed(1)}k`;
  return `${Math.round(val)}`;
}

export function fmtSignedNum(val: number, suffix = '', decimals = 0): string {
  const fixed = decimals > 0 ? val.toFixed(decimals) : `${Math.round(val)}`;
  return `${val > 0 ? '+' : ''}${fixed}${suffix}`;
}

export function fmtSignedK(val: number): string {
  if (Math.abs(val) >= 1000) {
    const k = val / 1000;
    return `${k > 0 ? '+' : ''}${k.toFixed(1)}k`;
  }
  return `${val > 0 ? '+' : ''}${Math.round(val)}`;
}

export function fmtCount(val: number, isCumulative: boolean): string {
  return isCumulative ? val.toFixed(1) : `${Math.round(val)}`;
}
