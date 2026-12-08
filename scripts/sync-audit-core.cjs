"use strict";
const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const canonical = fs.readFileSync(path.join(root, "app/web/core.js"), "utf8");
const studioPath = path.join(root, "docs/client-reviews/core.js");
const studio = fs.readFileSync(studioPath, "utf8");
const sections = [
  ["  const SCORE_KEYS", "  const esc"],
  ["  /* ---------- scoring", "  /* Paid services"],
  ["  const fmtInt", "  /* ---------- customer landing page"],
];

function boundary(source, marker) {
  const index = source.indexOf(marker);
  if (index < 0) throw new Error("Missing audit section boundary " + marker);
  return index;
}

let generated = studio;
for (const [start, end] of sections) {
  const block = canonical.slice(boundary(canonical, start), boundary(canonical, end));
  generated = generated.slice(0, boundary(generated, start)) + block + generated.slice(boundary(generated, end));
}
generated = generated.replace("REPORT_CSS, esc,", "REPORT_CSS, validateReport, esc,").replace("scoreLighthouse, scoreService, scoreReputation", "scoreLighthouse, scoreReputation");
if (process.argv.includes("--check")) {
  if (studio !== generated) throw new Error("Run node scripts/sync-audit-core.cjs to refresh the Studio copy.");
} else {
  fs.writeFileSync(studioPath, generated);
}

const peers = fs.readFileSync(path.join(root, "app/supabase/functions/_shared/local-peers.mjs"), "utf8");
const studioPeers = path.join(root, "docs/client-reviews/local-peers.mjs");
if (process.argv.includes("--check")) {
  if (fs.readFileSync(studioPeers, "utf8") !== peers) throw new Error("Regenerate the Studio local peer research module.");
} else {
  fs.writeFileSync(studioPeers, peers);
}
