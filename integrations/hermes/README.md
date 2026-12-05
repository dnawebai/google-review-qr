# Authorized review synchronization and Hermes integration

## Google prerequisites

The business owner or authorized manager must grant Google Business Profile access. Select the verified account/location resource (accounts/<account>/locations/<location>). Do not substitute a public Places ID. The official read endpoint uses OAuth business management scope; the exporter implements GET only and rejects redirects. Google does not offer a customer review-writing method through this API.

Official references:
- https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews/list
- https://developers.google.com/my-business/reference/rest/v4/accounts.locations.reviews

## Export into Review Insights

Use Python 3.10+ in a private runtime. Obtain an OAuth access token using the authorized account's secure credential manager or existing connector; inject GBP_ACCESS_TOKEN through the runtime's secret management, never a shell command containing the token. The token must be valid when running the export. This small CLI does not implement token refresh or provision OAuth credentials.

Create a private directory outside all Git repositories (mode 0700 on POSIX), then run:

```sh
python scripts/gbp_export.py --location accounts/ACCOUNT_ID/locations/LOCATION_ID --output "$HOME/private-review-data/reviews.json"
```

The example identifiers are placeholders. The exporter follows all pages, checks completeness, and writes a private JSON file (mode 0600 on POSIX) only after successful validation. It omits reviewer identity fields and does not log review text. Comments may still contain personal information; keep them private. Do not commit the export, upload it to a public website or send it to unauthorized services. Review Insights accepts this JSON. A location with zero reviews yields an empty array; the current dashboard displays no analysis for empty inputs.

## Hermes

The included dnaweb-review-monitor/SKILL.md is an Agent Skills-compatible workflow based on the Hermes skill format. Copy the skill directory into the existing Hermes runtime's configured private skills directory after reviewing it. Grant only the required read tools or provide a private sanitized export. The workflow makes no changes to Google, creates drafts only, and cannot infer ownership from a public Google listing. It is not yet installed on a running Hermes agent.

## Tests

```sh
python -m unittest discover -s tests -p test_gbp_export.py -v
```

These tests use simulated Google pages and do not contact real businesses. Live synchronization, credential refresh, agent execution and schedules are separate operational verification steps.
