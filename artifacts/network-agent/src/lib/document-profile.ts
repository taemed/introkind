import type { ProfileInput, ProfileSuggestion } from "@workspace/api-client-react";

const fields = ["name", "headline", "bio"] as const;
export type AutofilledProfile = Partial<ProfileSuggestion>;

/** Keep handwritten edits; a later document may replace untouched autofill. */
export function mergeDocumentProfile(
  current: ProfileInput,
  suggestion: ProfileSuggestion,
  previousAutofill: AutofilledProfile = {},
) {
  const profile = { ...current };
  const autofilled = { ...previousAutofill };
  const updated: string[] = [];
  for (const field of fields) {
    const value = suggestion[field].trim();
    if (!value) continue;
    if (!current[field].trim() || current[field] === previousAutofill[field]) {
      profile[field] = value;
      autofilled[field] = value;
      updated.push(field);
    }
  }
  return { profile, autofilled, updated };
}
