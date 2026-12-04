export const RULES: Readonly<Record<string, '2014' | '2024'>>;
export const ORDER: readonly string[];
export function keepNewest<E>(
  entriesByBook: Readonly<Record<string, readonly E[]>>,
  slugOf: (entry: E) => string,
): (E & { rules: '2014' | '2024'; source: string; reprints: string[] })[];
