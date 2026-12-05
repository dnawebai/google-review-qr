"use strict";
const ReviewInsights = (() => {
  const MAX_BYTES=2097152,MAX_REVIEWS=10000,MAX_COMMENT=10000;
  const CATEGORIES=[
    {name:"Wait times",regex:/\b(wait(?:ed|ing)?|slow|delay(?:ed|s)?|queue|lineup|line up)\b/i,action:"Review peak-hour staffing, queues and order pickup."},
    {name:"Service",regex:/\b(service|staff|rude|friendly|cashier|employee|attitude|manager)\b/i,action:"Review service training and how concerns are handled."},
    {name:"Food and product quality",regex:/\b(stale|fresh(?:ness)?|cold|burnt|undercooked|taste|bread|pastr(?:y|ies)|food|cake|coffee)\b/i,action:"Review product quality checks and freshness standards."},
    {name:"Price and value",regex:/\b(price|prices|expensive|overpriced|value|cost|charge(?:d|s)?)\b/i,action:"Review price clarity, portions and perceived value."},
    {name:"Cleanliness",regex:/\b(clean(?:liness)?|dirty|hygiene|messy|washroom|bathroom)\b/i,action:"Review cleaning procedures and customer-area inspections."},
    {name:"Availability and hours",regex:/\b(closed|hours|sold out|out of stock|unavailable|opening|availability)\b/i,action:"Review stock planning and the accuracy of published hours."}
  ];
  function csv(text){
    let rows=[],row=[],field="",quoted=false,closed=false;
    const endField=()=>{row.push(field);field="";closed=false;};
    const endRow=()=>{endField();if(row.some(v=>v.trim()))rows.push(row);row=[];if(rows.length>MAX_REVIEWS+1)throw Error("Maximum 10,000 reviews.");};
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){if(c==='"'){if(text[i+1]==='"'){field+='"';i++;}else{quoted=false;closed=true;}}else field+=c;continue;}
      if(c===","){endField();continue;}
      if(c==="\n"||c==="\r"){if(c==="\r"&&text[i+1]==="\n")i++;endRow();continue;}
      if(closed)throw Error("Unexpected character after quoted CSV field.");
      if(c==='"'){if(field.length)throw Error("Unexpected CSV quote.");quoted=true;continue;}
      field+=c;
    }
    if(quoted)throw Error("Unclosed quoted CSV field.");
    if(row.length||field.length||closed)endRow();
    if(!rows.length)throw Error("No review data found.");
    const headers=rows.shift().map(h=>h.trim().toLowerCase());
    const rating=headers.indexOf("rating"),comment=headers.indexOf("comment");
    if(rating<0||headers.filter(h=>h==="rating").length!==1||headers.filter(h=>h==="comment").length>1)throw Error("CSV requires exactly one rating column and at most one comment column.");
    return rows.map((r,i)=>{if(r.length!==headers.length)throw Error("CSV row "+(i+2)+" has the wrong number of columns.");return {rating:r[rating],comment:comment<0?"":r[comment]};});
  }
  function parse(raw){
    if(typeof raw!=="string"||new TextEncoder().encode(raw).length>MAX_BYTES)throw Error("Maximum file size is 2 MB.");
    const input=raw.replace(/^\uFEFF/,"").trim();
    if(!input)throw Error("No review data found.");
    let records;
    if(input.startsWith("[")||input.startsWith("{")){try{records=JSON.parse(input);}catch{throw Error("Invalid JSON.");}}
    else records=csv(input);
    if(!Array.isArray(records)||!records.length||records.length>MAX_REVIEWS)throw Error("Provide between 1 and 10,000 review records.");
    return records.map((r,i)=>{
      if(!r||typeof r!=="object"||Array.isArray(r))throw Error("Invalid review "+(i+1)+".");
      const value=typeof r.rating==="string"&&/^[1-5]$/.test(r.rating.trim())?Number(r.rating.trim()):r.rating;
      if(!Number.isInteger(value)||value<1||value>5)throw Error("Review "+(i+1)+" must have an integer rating from 1 to 5.");
      const comment=r.comment==null?"":r.comment;
      if(typeof comment!=="string"||comment.length>MAX_COMMENT)throw Error("Invalid or too-long comment in review "+(i+1)+".");
      return {rating:value,comment:comment.trim()};
    });
  }
  function analyze(reviews){
    const counts=[0,0,0,0,0],total=reviews.length;
    let points=0;
    for(const r of reviews){counts[r.rating-1]++;points+=r.rating;}
    const themes=CATEGORIES.map(c=>({name:c.name,action:c.action,count:reviews.filter(r=>r.rating<=3&&c.regex.test(r.comment)).length})).filter(c=>c.count).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));
    return {total,average:total?points/total:null,counts,positive:total?(counts[3]+counts[4])/total*100:0,negative:total?(counts[0]+counts[1])/total*100:0,themes};
  }
  function draft(review,business){
    const sign=business?" — "+business:"";
    if(review.rating<=2)return (review.comment?"Thank you for telling us about your experience. We are sorry it did not meet your expectations. We would appreciate the opportunity to understand your concerns and look into them. Please contact us directly if you would like to discuss your experience.":"Thank you for taking the time to leave a rating. We are sorry your experience did not meet your expectations. If you are comfortable sharing more details directly with us, we would appreciate the opportunity to learn from them.")+sign;
    if(review.rating===3)return "Thank you for your feedback. We appreciate the opportunity to learn what worked well and where we can improve. We hope to provide a better experience on your next visit."+sign;
    return "Thank you for your rating"+(review.comment?" and for sharing your feedback":"")+". We appreciate you taking the time to review your experience and hope to welcome you again."+sign;
  }
  return {MAX_BYTES,parse,analyze,draft};
})();
if(typeof module!=="undefined"&&module.exports)module.exports=ReviewInsights;
if(typeof document!=="undefined")(()=>{
  const $=id=>document.getElementById(id), status=$("status");
  let records=[],summary=null,page=0,revision=0,business="",drafts=new Map();
  const size=10,el=(tag,value)=>{const n=document.createElement(tag);if(value!==undefined)n.textContent=value;return n;};
  function clearResults(){records=[];summary=null;page=0;drafts.clear();$("dashboard").hidden=true;$("reviews").replaceChildren();$("distribution").replaceChildren();$("themes").replaceChildren();}
  function reset(){revision++;clearResults();$("data").value="";$("upload").value="";status.textContent="No reviews imported.";}
  function pct(n){return n.toFixed(1)+"%";}
  function renderSummary(){
    $("summary-title").textContent=(business||"Business")+" — review performance";
    $("average").textContent=summary.average.toFixed(2);$("total").textContent=summary.total.toLocaleString();$("positive").textContent=pct(summary.positive);$("negative").textContent=pct(summary.negative);
    const distribution=$("distribution");distribution.replaceChildren();
    for(let star=5;star>=1;star--){const count=summary.counts[star-1],row=el("div");row.className="barrow";const bar=el("progress");bar.max=summary.total;bar.value=count;bar.setAttribute("aria-label",star+" star reviews");row.append(el("span",star+" star"),bar,el("span",count+" ("+pct(count/summary.total*100)+")"));distribution.append(row);}
    const themes=$("themes");themes.replaceChildren();
    if(!summary.themes.length)themes.append(el("p","No predefined themes found in the imported 1–3-star comments."));
    for(const theme of summary.themes){const row=el("div");row.className="theme-entry";row.append(el("strong",theme.name+" · "+theme.count+" matching review(s)"),el("p",theme.action));themes.append(row);}
    $("dashboard").hidden=false;renderReviews();
  }
  function renderReviews(){
    const filter=$("filter").value;
    const list=records.map((r,i)=>({r,i})).filter(({r})=>filter==="all"||(filter==="low"?r.rating<=2:filter==="mid"?r.rating===3:r.rating>=4));
    const pages=Math.max(1,Math.ceil(list.length/size));page=Math.max(0,Math.min(page,pages-1));
    const parent=$("reviews");parent.replaceChildren();
    for(const {r,i} of list.slice(page*size,(page+1)*size)){
      const row=el("article");row.className="review-entry";row.append(el("strong","Review "+(i+1)+" · "+r.rating+" / 5"));
      row.append(el("blockquote",r.comment||"No written comment."));
      const label=el("label","Editable owner response");label.htmlFor="draft-"+i;const input=el("textarea");input.id=label.htmlFor;input.value=drafts.get(i)??ReviewInsights.draft(r,business);input.addEventListener("input",()=>drafts.set(i,input.value));row.append(label,input);
      const copy=el("button","Copy draft");copy.type="button";copy.className="secondary";const feedback=el("span");feedback.setAttribute("role","status");copy.addEventListener("click",async()=>{try{await navigator.clipboard.writeText(input.value);feedback.textContent=" Draft copied.";}catch{input.focus();input.select();feedback.textContent=" Select and copy manually.";}});row.append(copy,feedback);parent.append(row);
    }
    if(!list.length)parent.append(el("p","No reviews match this filter."));
    $("page").textContent="Page "+(page+1)+" of "+pages;
    $("prev").disabled=page===0;$("next").disabled=page>=pages-1;
  }
  $("upload").addEventListener("change",async()=>{
    const token=++revision;const file=$("upload").files[0];if(!file)return;
    clearResults();
    if(file.size>ReviewInsights.MAX_BYTES){$("data").value="";status.textContent="Maximum file size is 2 MB.";return;}
    try{const raw=await file.text();if(token!==revision)return;$("data").value=raw;status.textContent="File loaded. Select Analyze reviews.";}
    catch{if(token===revision){$("data").value="";status.textContent="Could not read file.";}}
  });
  $("data").addEventListener("input",()=>{revision++;clearResults();status.textContent="Select Analyze reviews to update results.";});
  $("business").addEventListener("input",()=>{revision++;clearResults();status.textContent="Select Analyze reviews to update results.";});
  $("analyze").addEventListener("click",()=>{
    revision++;clearResults();
    try{records=ReviewInsights.parse($("data").value);business=$("business").value.trim().slice(0,100);summary=ReviewInsights.analyze(records);page=0;renderSummary();status.textContent="Analyzed "+records.length+" imported reviews.";}
    catch(e){clearResults();status.textContent=e.message;}
  });
  $("reset").addEventListener("click",reset);
  $("filter").addEventListener("change",()=>{page=0;renderReviews();});$("prev").addEventListener("click",()=>{page--;renderReviews();});$("next").addEventListener("click",()=>{page++;renderReviews();});
  $("export").addEventListener("click",()=>{
    if(!summary)return;
    const blob=new Blob([JSON.stringify({business,source:"user-imported review sample",generatedAt:new Date().toISOString(),...summary},null,2)],{type:"application/json"});
    const url=URL.createObjectURL(blob),a=el("a");a.href=url;a.download="dnaweb-review-insights.json";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);
  });
})();
