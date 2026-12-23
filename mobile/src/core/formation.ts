export type Part = { text: string; meaning: string | null };

/** "ad- (yanına) + sist (durmak); note" → its parts, to be drawn as blocks, and the note. */
export function parseFormation(formation: string): { parts: Part[]; note: string | null } {
  const [sum, ...rest] = formation.split('; ');
  const parts = sum.split(' + ').map((part): Part => {
    const match = /^(.+?) \((.+)\)$/.exec(part);
    return match ? { text: match[1], meaning: match[2] } : { text: part, meaning: null };
  });
  return { parts, note: rest.join('; ') || null };
}
