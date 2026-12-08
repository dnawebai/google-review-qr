# DNA WEB reporting standard

DNA-WEB-AUDIT-1.0 uses one canonical report model and renderer in `app/web/core.js`. The static Studio receives a generated copy of the report sections through `node scripts/sync-audit-core.cjs`. Keep both checked in and run the script with `--check` in review. Use the shared renderer for browser print, HTML exports and the batch PDF/PNG builder.

## Research contract

Resolve the exact business and location before merging any provider response. Record the authority, URL, collection timestamp, reported values and known gaps for each source. Identify complete rating populations and separate samples explicitly. When Google does not return a distribution, check authorized profile data and branch-specific public review directories. Record why a candidate was excluded, especially when a directory pools locations. Do not turn an average into a distribution.

Accept peers only when their services, audience and market support comparison. Document the selected group and any geographic expansion. Treat consular services and other entities with materially different roles as alternatives when their ratings cannot be compared. For historical regenerations keep the original evidence date distinct from the report date.

## Central release gate

RED indicates invalid or inconsistent data or a layout failure. Reject it in distribution paths. AMBER indicates incomplete evidence. The batch builder accepts AMBER only with operator review recorded in the evidence input. Browser export is available for existing entitled reports with explicitly disclosed gaps and blocks invalid data or measured layout overflow. GREEN requires verified evidence and a passing layout. Internal statuses stay in the evidence record.

The batch runner needs Node, Playwright Chromium and Poppler's pdfinfo and pdftotext. Use `node scripts/build-reports.cjs research.json`. Pass `CHROMIUM_PATH` to use an installed compatible Chromium. Keep generated evidence and artifacts in private report storage. The date and business identifier separate historical output batches.

## Production promotion

Verify the live Vercel project's source, compare its served assets with the proposed branch and preserve live-only changes before release. Verify cached data provenance and the batch and Studio paths on staging. The supplied Aveiro image is the visual acceptance target. An exact image comparison needs the original downloadable asset or a lossless export. Keep QR destinations, checkout, billing, and account data outside report migrations.
