import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
import { runInNewContext } from "node:vm";
import { test } from "node:test";
import assert from "node:assert/strict";
const raw = readFileSync(new URL("./index.ts", import.meta.url), "utf8");
const begin = raw.indexOf("// Proposal evidence is the report snapshot");
const end = raw.indexOf("const CHAINS =", begin);
assert.ok(begin >= 0 && end > begin);
const source = stripTypeScriptTypes(raw.slice(begin,end), {mode:"strip"});
const {compose,proposalFinding,hasPolicyFooter} = runInNewContext(
  'const APP="https://dnaweb.ai/reviews/qr";\n' + source + '\n({compose,proposalFinding,hasPolicyFooter})'
);
const now=Date.parse("2026-12-10T18:00:00Z");
const place={place_id:"ChIJ_synthetic",name:"Example"};
const date=new Date(now-864e5).toISOString();
const id="00000000-0000-4000-8000-000000000001";
const base=()=>({id,status:"ready",data:{f:{title:"Example Furniture",place_id:place.place_id,verified_at:date,rating:4.8,reviews:20},c:[["A",4.8,100],["B",4.9,120],["C",4.7,150]]}});
const unsub="https://dnaweb.ai/reviews/qr/unsubscribe?u="+"a".repeat(36);
const draft=(c,lang="en")=>compose(place,c,"123 Example Street",unsub,lang,now);
test("growth offer is factual and priced, uses free preview and policy footer",()=>{
 const d=draft(base()); assert.equal(d.finding.plan,"grow"); assert.match(d.text,/US\$49 one-time/);
 assert.match(d.text,/3 of 3 comparable listings/); assert.match(d.text,/not a search ranking/);
 assert.match(d.text,/free preview/); assert.match(d.text,/not guaranteed/); assert.match(d.text,/every customer/);
 assert.ok(d.text.includes(unsub)&&hasPolicyFooter(d.text));
 assert.doesNotMatch(d.text,/shows them first|Most of your customers are happy|money back|7-day|full check, free|Cipriani/);
});
test("modest peer gap recommends Grow (Audit retired); not a subscription",()=>{
 const c=base(); c.data.f.reviews=90; c.data.c=[["A",4.8,100],["B",4.8,110],["C",4.7,115]];
 const d=draft(c);assert.equal(d.finding.plan,"grow");assert.match(d.text,/US\$49 one-time/);
 assert.match(d.text,/Grow includes the full audit/);assert.doesNotMatch(d.text,/Activate Protect/);
});
test("Portuguese preserves one-time billing and consent-neutral footer",()=>{
 const d=draft(base(),"pt");assert.match(d.text,/US\$49, pagamento único/);
 assert.match(d.text,/pré-visualização gratuita/);assert.match(d.text,/não representa a posição/);assert.ok(hasPolicyFooter(d.text));
});
for (const [label,mutate] of [
 ["wrong place",c=>c.data.f.place_id="different"],["missing snapshot date",c=>delete c.data.f.verified_at],
 ["stale",c=>c.data.f.verified_at=new Date(now-31*864e5).toISOString()],
 ["future",c=>c.data.f.verified_at=new Date(now+1).toISOString()],
 ["missing rating",c=>c.data.f.rating=null],["string rating",c=>c.data.f.rating="4.8"],
 ["missing review count",c=>c.data.f.reviews=null],["string review count",c=>c.data.f.reviews="20"],
 ["queued report",c=>c.status="queued"],["closed listing",c=>c.data.f.closed="CLOSED_PERMANENTLY"],
 ["bad name",c=>c.data.f.title="Example\nBcc: x@example.test"],["bad report reference",c=>c.id="invalid"],
 ["too few peers",c=>c.data.c=[["A",4.8,100],["B",4.8,120]]],
 ["unqualified comparison",c=>c.data.c=[["A",4.8,12],["B",4.8,100],["C",4.8,200]]]
]) test(label+" produces no proposal",()=>{const c=base();mutate(c);assert.equal(draft(c),null)});
test("manual draft approval and original send action remain separate",()=>{
 assert.match(raw,/status: "draft",\s*note: PROPOSAL_CATALOG/);
 assert.match(raw,/case "approve": return await mark\(body, "approved"\)/);
 assert.match(raw,/case "send": return await send\(body\)/);
 assert.match(raw,/if \(!same\(req.headers.get\("x-outreach-token"\)/);
});
