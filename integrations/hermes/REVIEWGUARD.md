# DNA WEB ReviewGuard pilot

This draft implements an optional, local-only comment advisory for the three Aveiro routes and the reusable client-page generator. The rating is initially unselected. Every rating has the same direct Google link, which remains usable even with JavaScript disabled or a warning present. Copying is a separate, optional action; comments are never transmitted by the page. The narrow rules detect possible links, email addresses and North American phone numbers. They do not classify truth, threats, fake accounts, sentiment or all Google violations. No external AI model is configured for the page. Existing non-Aveiro generated pages need separate regeneration and regression testing before rollout.

## Optional identity service — next integration

The static Pages host cannot read the active Google Maps account or call a Google review submission API. An optional server-hosted Google Sign-In integration can verify an ID token's signature, issuer, audience, expiry and a single-use session nonce through Google's supported SDK. Use a tenant-scoped HMAC of the stable subject, minimal data retention, explicit consent, and no public storage. Verify purchase only with an optional signed receipt token supplied by the merchant POS; use atomic redemption and short expiry in the private backend. A verified account or receipt is not proof of a truthful review; unverified is not fake. Never make authentication, receipt proof or advisory agreement a condition of opening Google. Don't compare or claim to know the final posting account. No OAuth client, server endpoint, consent configuration, POS, or live identity verification is implemented in this pilot.

## Hermes monitoring

Use the existing authorized read-only review exporter and the updated Hermes skill; do not upload reviewer data to this public repository. The agent may prepare private potential-policy-violation cases, not submit them. No runtime installation or merchant credentials are provided in this change.

## Tests

Run node docs/client-reviews/test.cjs and node docs/client-reviews/reviewguard.test.cjs. The existing agent-skills repository supplies review, security, and test-agent guidance; external agent execution and browser/device testing remain release gates. Recheck current Google Maps policy before release: https://support.google.com/contributionpolicy/answer/7400114 .
