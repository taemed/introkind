export const INDUSTRIES = [
  "AI and software", "Climate", "Fintech", "Health", "Consumer", "Developer tools",
  "Education", "Hardware", "Cybersecurity", "Enterprise SaaS", "Financial services",
  "Biotech", "Pharmaceuticals", "Medical devices", "Energy", "Sustainability",
  "Manufacturing", "Robotics", "Automotive", "Aerospace", "Real estate",
  "Construction", "Retail", "E-commerce", "Media and entertainment", "Gaming",
  "Marketing and advertising", "Consulting", "Legal services", "Logistics",
  "Travel and hospitality", "Food and agriculture", "Sports and fitness",
  "Telecommunications", "Government", "Nonprofits", "Research and academia",
] as const;

export const CITIES = [
  "Remote", "San Francisco Bay Area", "New York", "London", "Berlin", "Bangalore",
  "Toronto", "Boston", "Los Angeles", "Seattle", "Austin", "Chicago", "Miami",
  "Washington DC", "Vancouver", "Montreal", "Paris", "Amsterdam", "Dublin",
  "Manchester", "Cambridge", "Zurich", "Stockholm", "Copenhagen", "Barcelona",
  "Madrid", "Lisbon", "Munich", "Dubai", "Abu Dhabi", "Riyadh", "Doha",
  "Cairo", "Nairobi", "Lagos", "Cape Town", "Johannesburg", "Mumbai", "Delhi",
  "Hyderabad", "Singapore", "Hong Kong", "Tokyo", "Seoul", "Shanghai",
  "Beijing", "Taipei", "Jakarta", "Sydney", "Melbourne", "Auckland",
  "São Paulo", "Mexico City", "Bogotá", "Buenos Aires", "Santiago",
] as const;

export function targetingTokens(value: string) {
  const seen = new Set<string>();
  return value.split(",").map(v => v.trim().replace(/\s+/g, " ")).filter(v => {
    const key = v.toLocaleLowerCase();
    if (!key || seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}

export function toggleTargeting(value: string, choice: string, broadOption: string) {
  const selected = targetingTokens(value);
  const key = choice.toLocaleLowerCase();
  if (selected.some(v => v.toLocaleLowerCase() === key))
    return selected.filter(v => v.toLocaleLowerCase() !== key).join(", ");
  if (key === broadOption.toLocaleLowerCase()) return broadOption;
  return [...selected.filter(v => v.toLocaleLowerCase() !== broadOption.toLocaleLowerCase()), choice].join(", ");
}

export function addCustomTargeting(value: string, draft: string, broadOption: string, maxLength: number) {
  const additions = targetingTokens(draft);
  if (!additions.length) return { value, error: "Enter a custom option first." };
  const broadKey = broadOption.toLocaleLowerCase();
  const specifics = additions.filter(v => v.toLocaleLowerCase() !== broadKey);
  const next = specifics.length
    ? targetingTokens([...targetingTokens(value).filter(v => v.toLocaleLowerCase() !== broadKey), ...specifics].join(", ")).join(", ")
    : broadOption;
  if (next.length > maxLength) return { value, error: `Keep your selections within ${maxLength} characters. Remove an option before adding more.` };
  return { value: next, error: "" };
}
