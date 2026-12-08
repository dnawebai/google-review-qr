type KeywordInput = {
  category: string;
  city: string;
  title: string;
  description: string;
  heading: string;
};

const generic = new Set(["and", "the", "business", "store", "shop", "service", "services", "center", "centre"]);

function words(text: string): string[] {
  return text.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().match(/[\p{L}\p{N}]+/gu) || [];
}

export function assessHomepageKeywords(input: KeywordInput) {
  const terms = words(input.category).filter(word => word.length >= 3 && !generic.has(word));
  if (!terms.length) return { keywordScore: null, keywordChecks: null };
  const title = words(input.title);
  const description = words(input.description);
  const heading = words(input.heading);
  const city = words(input.city).join(" ");
  const containsCategory = (field: string[]) => terms.some(term => field.includes(term));
  const keywordChecks = {
    titleCategory: containsCategory(title),
    descriptionCategory: containsCategory(description),
    headingCategory: containsCategory(heading),
    locality: !!city && [title, description, heading].some(field => (" " + field.join(" ") + " ").includes(" " + city + " ")),
  };
  return { keywordScore: 1 + Object.values(keywordChecks).filter(Boolean).length, keywordChecks };
}
