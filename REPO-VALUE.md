# Which repositories help Client Reviews QR

Goal: a product that finds local businesses, reaches out to them, talks with them and makes money,
with a message any shop owner understands. I read each repository in this workspace and asked one
question: does it help sell more review signs and reports, honestly?

Verdicts: **Use now** (already used, or built next), **Use later** (useful once the basics work),
**Skip** (no value for this product), **Never** (harmful).

## Use now

| Repository | What it gives us | How we use it | Status |
|---|---|---|---|
| impeccable | A design method with a quality bar and a checker for AI-looking pages | The redesign of dnaweb.ai/reviews/qr: warm look, real photo, plain message, `impeccable detect` check | Done |
| emilkowalski/skills | Design-engineering skills: animation standards, layout-shift hunting, UI stress tests, taste | Applied to dnaweb.ai/reviews/qr: measured layout shift on a slow phone connection and fixed the language jump (Chinese page went from 0.20 to 0), and checked every animation against the standards (reduced-motion now keeps gentle fades instead of switching everything off). Next: `break-ui` on the report screens with long business names and many languages | Done, more to apply |
| founder-skill | Business checks: offer, pricing, brand, marketing, launch, competitors | Message and price structure: gain first, one-time prices ($0 / $49 / $197), no subscription, 7-day refund | Applied in the page copy |
| google-maps-scraper-kit | A local Google Maps lead finder (name, phone, website, rating, review count) | Find shops with few reviews in a city. For the automatic engine we use the official Google Places API on the server instead, because it is reliable and allowed; the kit stays a manual tool for one-off city lists | Next: outreach engine |
| crawl4ai / firecrawl | Turn a website into clean text | Find a public contact email and the logo on a lead's own website, to personalize the first email and the sign preview | Next: outreach engine |
| agency-ninja-agents (sales: outbound strategist, discovery coach, offer and lead-gen strategist, proposal strategist) | Proven playbooks for cold outreach and follow-up | Shape the outreach emails: one clear gain, one number from their own free check, one link, no pressure, unsubscribe in every email | Next: outreach engine |
| elpgpt_HERMES-AGENT | Your governed AI workforce, with a DNA WEB company folder and approval rules | Home for the outreach agent later: the same "human approves first" rule you chose (first 10 emails wait for your go) | Next: wire the engine's approval step here once it runs |

## Use later

| Repository | Why it can help | When |
|---|---|---|
| aurelis-review-intelligence | Review intelligence across several platforms | When customers ask about reviews beyond Google (TripAdvisor, Yelp, Facebook) |
| google-api-nodejs-client | Official Google Business Profile API client | For the Review Kit: read new reviews and help owners reply, with their permission |
| elpgpt-image-taste-skill, awesome-design-md | Image and design references | Future campaign pages per country or business type |
| awesome-llm-apps, 500-AI-Agents | Example agents (email assistants, sales agents) | Ideas for a reply assistant once replies arrive |
| agentmemory, claude-memory | Long-term memory for agents | When the outreach agent needs to remember each conversation with a shop |
| Agent-Reach, api-anything | Give agents access to more websites and APIs | Only if a market needs a channel email does not reach (for example WhatsApp Business, through its official API) |
| google-agent-skils | Agent skills for Google services | When we add Google Business Profile features |

## Skip

These are good projects, but they do not help sell review signs: ghidra-reverse-engeniring (reverse
engineering), docling (document conversion), coolify (self-hosting; we already run on Vercel and
Supabase for close to $0), astryx (a design system; impeccable covers our needs), craft-anything and
designcraft (desktop apps), ai-engineering-from-scratch (a course), agent-toolkit-for-aws (we do not
use AWS), graphify (graph visualisation), awesome-harness-engineering and agentic-awesome-skills
(reading lists), agent-skills and agent-skills-vercel (engineering process; useful for how we code,
not for what we sell), hermes-agent (the public framework; your private elpgpt_HERMES-AGENT is the one
we use), dnaweb-ai (the main website; it already hosts the /reviews/qr route and stays as it is).

automaton is skipped on purpose: an agent that spends money and replicates on its own goes against
your $10 budget limit and the "you approve first" rule.

## Never

**google-review-automation** writes fake reviews with AI and posts them through automated browser
accounts. That is fraud under Google's rules and consumer protection law. Using it would get the
businesses we serve suspended from Google Maps and would destroy the one thing this product sells:
believable reviews. It must stay out of this project, and we recommend deleting or archiving it.

## What this means in practice

1. The page now tells owners what they gain, what they pay and why it works (done).
2. The customer review page is neutral: customers choose any rating, every rating goes to Google (done).
3. Next: the automatic outreach engine. It finds shops with Places, runs the free check, finds a contact
   email on their website, and writes a short personal email. You approve the first 10, then it sends
   up to 50 a day, every email with an unsubscribe link.
