import type { CategorisationRule } from "./types";

/**
 * Finds the first matching categorisation rule for a given transaction description and type.
 * Exported here so both Money Settings (live test box) and Phase 4 CSV import reuse it.
 */
export function matchCategorisationRule(
  description: string,
  type: "expense" | "income",
  rules: CategorisationRule[]
): CategorisationRule | null {
  const normalized = description.trim().toLowerCase();
  if (!normalized) return null;

  for (const rule of rules) {
    if (rule.type !== type) continue;
    for (const kw of rule.keywords) {
      const cleaned = kw.trim().toLowerCase();
      if (cleaned && normalized.includes(cleaned)) {
        return rule;
      }
    }
  }
  return null;
}

export function resolveCategoryFromRules(
  description: string,
  type: "expense" | "income",
  rules: CategorisationRule[],
  fallbackCategoryId?: string
): string | undefined {
  const match = matchCategorisationRule(description, type, rules);
  return match?.categoryId ?? fallbackCategoryId;
}
