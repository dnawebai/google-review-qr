"use strict";
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const C = require("./core.js");
async function run(){
 const callbacks={}; const copied=[];
 const nodes={chosen:{},comment:{value:"",addEventListener:(e,f)=>callbacks[e]=f,focus(){},select(){}}, "reviewguard-warning":{hidden:true,textContent:""}, "copy-comment":{addEventListener:(e,f)=>callbacks[e]=f}};
 const radios=Array.from({length:5},(_,i)=>({value:String(i+1),checked:false,parentElement:{classList:{toggle(){}}},addEventListener(){}}));
 const document={querySelectorAll:()=>radios,getElementById:id=>nodes[id]};
 vm.runInNewContext(C.LANDING_SCRIPT,{document,navigator:{clipboard:{writeText:async t=>copied.push(t)}}});
 assert.equal(nodes.chosen.textContent,"No rating selected");
 for(const draft of ["Terrible service. I will never return.","Great service!","O serviço foi péssimo.","I paid $12.50."]){
  nodes.comment.value=draft;callbacks.input();assert.equal(nodes["reviewguard-warning"].hidden,true);
 }
 for(const draft of ["contact jane@example.com","Visit https://example.com","Call (416) 555-0123"]){
  nodes.comment.value=draft;callbacks.input();assert.equal(nodes["reviewguard-warning"].hidden,false);
  await callbacks.click();assert.equal(copied.at(-1),draft);
 }
 nodes.comment.value="Terrible service.";callbacks.input();await callbacks.click();assert.equal(copied.at(-1),"Terrible service.");
 for(const file of ["../aveirobakery/index.html","../demos/aveiro-personal-review.html","../r/aveiro-bakery/index.html"]){
 const page=fs.readFileSync(path.join(__dirname,file),"utf8");
 assert(!/type="radio"[^>]*\bchecked\b/.test(page));
 assert(page.includes('href="https://search.google.com/local/writereview?placeid=ChIJ4WNZeE5dK4gRlYtszhMUFUY"'));
 assert(page.includes("connect-src 'none'"));
 assert(page.includes("<script>"+C.LANDING_SCRIPT+"</script>"));
 }
 console.log("ReviewGuard pilot tests passed");
}
run().catch(e=>{console.error(e);process.exitCode=1;});
