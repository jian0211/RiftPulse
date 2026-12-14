export interface WinRateSplitSummary {
  metWinRate: number | null;
  missWinRate: number | null;
  metWins: number;
  metTotal: number;
  missWins: number;
  missTotal: number;
  winRateGap: number | null;
}

export function averageNumbers(values: readonly number[]): number {
  if (values.length === 0) return 0;
  let sum = 0;
  for (const value of values) {
    sum += value;
  }
  return sum / values.length;
}

export function averageOptional(values: ReadonlyArray<number | null>): number | null {
  const valid = values.filter((v): v is number => v !== null);
  return valid.length > 0 ? averageNumbers(valid) : null;
}

export function clampNumber(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function round1(value: number): number {
  return Number(value.toFixed(1));
}

export function round2(value: number): number {
  return Number(value.toFixed(2));
}

export function computeWinRateSplit<T extends { win: boolean }>(
  rows: readonly T[],
  predicate: (row: T) => boolean | null
): WinRateSplitSummary {
  let metWins = 0;
  let metTotal = 0;
  let missWins = 0;
  let missTotal = 0;

  for (const row of rows) {
    const verdict = predicate(row);
    if (verdict === true) {
      metTotal += 1;
      if (row.win) metWins += 1;
    } else if (verdict === false) {
      missTotal += 1;
      if (row.win) missWins += 1;
    }
  }

  const metWinRate = metTotal > 0 ? Math.round((metWins / metTotal) * 100) : null;
  const missWinRate = missTotal > 0 ? Math.round((missWins / missTotal) * 100) : null;
  return {
    metWinRate,
    missWinRate,
    metWins,
    metTotal,
    missWins,
    missTotal,
    winRateGap: metWinRate !== null && missWinRate !== null ? metWinRate - missWinRate : null,
  };
}
