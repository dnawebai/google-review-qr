# Structured report input and evidence

The batch builder accepts an object keyed by business. Each value can contain `facts` plus a `reviewed` boolean, or use the legacy listing shape with `f`, `w`, and `c`. Use a date per source and `collectedAt` on legacy data when the provider supplies it. Only mark `reviewed` after checking source identity, comparability and gaps.

| Fact | Contract |
|---|---|
| Business | Official name, full verified address, optional website, category and report date |
| Rating | Google rating 1–5 and a nonnegative integer count, or unavailable |
| Distribution | Five integer counts in 5-to-1 order, a source, notes, and scope of sample or population |
| Peers | Verified names, Google ratings and counts from the documented comparison group |
| SEO | Nullable 1–5 scores for listing, on-page checks, keyword content, digital services and reputation |
| Financial | Verified currency and explicit opt-in to applicable evidence, with source reference |
| Sources | Listing, review and SEO records in order, followed by financial evidence when used. Include name, URL and collection date where available. |

Use the optional `verifiedLogo` only for a verified business asset already normalized to a PNG, JPEG or WebP data URI. Use a short executive assessment and direct recommendations in a master layout that reserves room for all required sections. Long text that overflows the minimum scale fails the layout check.

Pass a vetted, branch-specific Restaurantji URL in the optional `reviewDirectoryCandidates` array. The batch fallback checks the listing name, street, locality and postal code, records unsuccessful attempts, and labels counts estimated from published percentages. A Google or operator-supplied distribution takes precedence.
