export function getCodeRelevance(codigo: unknown, query: string): number {
  const q = query.trim().toLowerCase();
  if (!q) return 3;

  const code = String(codigo ?? "").trim().toLowerCase();
  if (!code) return 3;

  if (code === q) return 0;
  if (code.startsWith(q)) return 1;
  if (code.includes(q)) return 2;

  const terms = q.split(/\s+/).filter(Boolean);
  if (terms.length > 1 && terms.every((term) => code.includes(term))) return 2;

  return 3;
}

export function compareCodeRelevance(a: unknown, b: unknown, query: string): number {
  return getCodeRelevance(a, query) - getCodeRelevance(b, query);
}
