export interface GermanRecord {
  name: string;
  level: number;
  school: string;
  classes: string[];
  components: string[];
  ritual: boolean;
  concentration: boolean;
  casting: string;
  range: string;
  duration: string;
  material: string;
  body: unknown[];
}
export function parseGerman(left: string, right: string): GermanRecord[];
export function germanText(
  key: string,
  record: GermanRecord,
): {
  text: string;
  higher?: string;
  material?: string;
  casting: string;
  range: string;
  duration: string;
};
export function pairGerman<S extends { index: string }>(
  english: readonly S[],
  german: readonly GermanRecord[],
  pairs: Record<string, string>,
): { key: string; record: GermanRecord }[];
