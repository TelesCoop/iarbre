/** Return a copy of `values` with `value` removed when present, appended otherwise. */
export const toggleValue = <T>(values: T[], value: T): T[] =>
  values.includes(value) ? values.filter((v) => v !== value) : [...values, value]
