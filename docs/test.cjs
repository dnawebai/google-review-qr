const assert=require("node:assert/strict"),fs=require("node:fs");
global.qrcode=require("./vendor/qrcode-generator.js");
const JSZip=require("./vendor/jszip.js"), qr=require("./app.js");
(async()=>{
const links=["https://g.page/r/Example_123/review","https://g.page/legacy/review","https://search.google.com/local/writereview?placeid=ChIJ_example","https://www.google.com/maps/place//data=!4m3!3m2!1s0x123:0x456!12e1"];
for(const link of links){assert(qr.valid(link));assert.equal(qr.classify(link).review,link);}
for(const url of ["https://g.page.evil.com/r/x/review","javascript:alert(1)",links[0]+"?rating=5",links[0]+"\n","http://g.page/r/a/review"])assert(!qr.valid(url));
assert.equal(qr.classify("Bakery, Oakville").query,"Bakery, Oakville");
assert.equal(qr.classify("https://www.example.com/menu, Oakville").query,"example.com Oakville");
assert.equal(qr.classify("https://www.google.com/maps/place/Example+Bakery/").query,"Example Bakery");
assert.equal(qr.classify("https://www.google.com/maps/search/?api=1&query=Example&query_place_id=ChIJ_example").review,links[2]);
assert.equal(qr.classify("Example | "+links[0]).name,"Example");
assert.equal(qr.classify("https://maps.app.goo.gl/test").manual,"https://maps.app.goo.gl/test");
assert.equal(qr.reviewForPlace({id:"ChIJ_example",googleMapsLinks:{writeAReviewURI:links[3]}}),links[3]);
assert.equal(qr.reviewForPlace({id:"ChIJ_example"}),links[2]);
assert.equal(qr.reviewForPlace({id:"bad"}),null);
assert.equal(qr.slug("../test"),"test");
const zip=new JSZip(),out=[];
for(let i=0;i<links.length;i++){
 const svg=qr.svg(links[i]);zip.file(i+".svg",svg);
 out.push({url:links[i],svg,matrix:qr.matrix(links[i])});
}
const bytes=await zip.generateAsync({type:"nodebuffer"});
const reopened=await JSZip.loadAsync(bytes);
assert.equal(Object.keys(reopened.files).length,4);
assert.equal(await reopened.file("0.svg").async("string"),out[0].svg);
fs.writeFileSync("qr-test-output.json",JSON.stringify(out));
console.log("All JS assertions passed: direct URLs, malicious URL rejection, name/domain/listing parsing, official review selection, ZIP integrity.");
})().catch(e=>{console.error(e);process.exitCode=1;});
