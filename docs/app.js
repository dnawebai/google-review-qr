"use strict";
const ReviewQR = (() => {
  const directPatterns=[
    /^https:\/\/g\.page\/(?:r\/)?[A-Za-z0-9_-]+\/review$/,
    /^https:\/\/search\.google\.com\/local\/writereview\?placeid=[A-Za-z0-9_-]+$/,
    /^https:\/\/www\.google\.com\/maps\/place\/\/data=!4m3!3m2!1s0x[0-9a-fA-F]+:0x[0-9a-fA-F]+!12e1$/
  ];
  function valid(value) {
    return typeof value === "string" && value.length<=512 && value===value.trim() && directPatterns.some(p=>p.test(value));
  }
  function classify(raw) {
    if(typeof raw!=="string"||!raw.trim()||raw.length>512) throw Error("Enter a business or link (up to 512 characters).");
    const [label,...rest]=raw.split("|");
    const explicit=rest.length>0;
    const value=(explicit?rest.join("|"):label).trim();
    const name=explicit?label.trim():"";
    if(valid(value)) return {name:name||value,review:value};
    const comma=value.indexOf(",");
    const primary=comma<0?value:value.slice(0,comma).trim();
    const location=comma<0?"":value.slice(comma+1).trim();
    if(/^https?:\/\//i.test(primary)||/^(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(primary)){
      const u=new URL(/^https?:\/\//i.test(primary)?primary:"https://"+primary);
      if(u.username||u.password||!u.hostname) throw Error("Invalid website URL.");
      const maps=u.hostname==="maps.google.com"||(["www.google.com","google.com"].includes(u.hostname)&&u.pathname.startsWith("/maps"));
      if(maps){
        const pid=u.searchParams.get("query_place_id")||u.searchParams.get("place_id");
        if(pid&&/^[A-Za-z0-9_-]{5,256}$/.test(pid)) return {name:name||value,review:"https://search.google.com/local/writereview?placeid="+pid};
        const m=u.pathname.match(/\/maps\/place\/([^/]+)/);
        const query=m?decodeURIComponent(m[1]).replace(/\+/g," "):u.searchParams.get("query")||u.searchParams.get("q");
        if(query) return {name,query:[query,location].filter(Boolean).join(" ")};
        return {name,manual:primary};
      }
      if(["maps.app.goo.gl","goo.gl","g.page"].includes(u.hostname))return {name,manual:primary};
      return {name,query:[u.hostname.replace(/^www\./,""),location].filter(Boolean).join(" "),domain:u.hostname.replace(/^www\./,"")};
    }
    return {name,query:value};
  }
  function matrix(url) {
    if(!valid(url)) throw Error("Invalid direct review link.");
    const qr=qrcode(0,"M");qr.addData(url,"Byte");qr.make();
    const n=qr.getModuleCount();
    return Array.from({length:n},(_,r)=>Array.from({length:n},(_,c)=>qr.isDark(r,c)));
  }
  function svg(url) {
    const m=matrix(url),n=m.length+8,paths=[];
    for(let r=0;r<m.length;r++)for(let c=0;c<m.length;c++)if(m[r][c])paths.push("M"+(c+4)+" "+(r+4)+"h1v1h-1z");
    return '<svg xmlns="http://www.w3.org/2000/svg" width="'+n*10+'" height="'+n*10+'" viewBox="0 0 '+n+' '+n+'" shape-rendering="crispEdges"><rect width="'+n+'" height="'+n+'" fill="white"/><path fill="black" d="'+paths.join("")+'"/></svg>';
  }
  function paint(url,canvas) {
    const m=matrix(url),size=10,n=(m.length+8)*size;
    canvas.width=canvas.height=n;
    const ctx=canvas.getContext("2d");
    ctx.fillStyle="#fff";ctx.fillRect(0,0,n,n);ctx.fillStyle="#000";
    for(let r=0;r<m.length;r++)for(let c=0;c<m.length;c++)if(m[r][c])ctx.fillRect((c+4)*size,(r+4)*size,size,size);
    return canvas;
  }
  function slug(name){return name.replace(/[^A-Za-z0-9_-]+/g,"-").replace(/^[-_]+|[-_]+$/g,"").slice(0,70)||"business";}
  function reviewForPlace(place){
    const official=place.googleMapsLinks?.writeAReviewURI;
    if(valid(official))return official;
    if(typeof place.id==="string"&&/^[A-Za-z0-9_-]{5,256}$/.test(place.id))return "https://search.google.com/local/writereview?placeid="+place.id;
    return null;
  }
  return {valid,classify,matrix,svg,paint,slug,reviewForPlace};
})();
if(typeof module!=="undefined"&&module.exports){module.exports=ReviewQR;}
if(typeof document!=="undefined")(()=>{
  const $=id=>document.getElementById(id),selected=new Map(),status=$("status");
  let previewUrl=null,libraryPromise=null,busy=false,searching=false;
  const elem=(tag,text)=>{const x=document.createElement(tag);if(text!==undefined)x.textContent=text;return x;};
  function button(label,fn){const x=elem("button",label);x.type="button";x.className="secondary";x.addEventListener("click",fn);return x;}
  function link(label,url){const a=elem("a",label);a.href=url;a.target="_blank";a.rel="noopener noreferrer";return a;}
  function download(blob,name){const href=URL.createObjectURL(blob),a=elem("a");a.href=href;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(href),2000);}
  function preview(name,url){
    previewUrl=url; $("preview-name").textContent=name;
    ReviewQR.paint(url,$("qr"));
    $("png").href=$("qr").toDataURL("image/png");
    $("png").download=ReviewQR.slug(name)+".png";
    $("verify").href=url;$("preview").hidden=false;
  }
  function renderSelected(){
    $("confirmed").replaceChildren();
    for(const [url,name] of selected){
      const row=elem("div");row.className="candidate";
      row.append(elem("strong",name),link("Verify review link",url),button("Preview",()=>preview(name,url)),button("Remove",()=>{
        selected.delete(url);if(previewUrl===url){previewUrl=null;$("preview").hidden=true;}renderSelected();
      }));
      $("confirmed").append(row);
    }
    $("count").textContent=selected.size;
    $("download").disabled=busy||!selected.size;
  }
  function addCandidate(parent,name,url,desc){
    if(!ReviewQR.valid(url))return;
    const row=elem("div");row.className="candidate";row.append(elem("strong",name));
    if(desc)row.append(elem("p",desc));
    row.append(link("Verify Google review form",url),button("Confirm location",()=>{
      if(selected.size>=20&&!selected.has(url)){status.textContent="Maximum 20 confirmed locations.";return;}
      selected.set(url,name);renderSelected();preview(name,url);status.textContent="Location confirmed.";
    }));
    parent.append(row);
  }
  function manual(parent,input){
    const search=input.manual||"https://www.google.com/maps/search/?api=1&query="+encodeURIComponent(input.query);
    parent.append(link("Open Google Maps to find listing",search));
    parent.append(elem("p","Confirm the location in Google Maps, then paste its direct review link or a Maps link containing a Place ID below."));
    const field=elem("input");field.type="url";field.placeholder="https://g.page/r/…/review";field.setAttribute("aria-label","Direct Google review link");
    rowManual(parent,field,input);
  }
  function rowManual(parent,field,input){
    parent.append(field,button("Validate review link",()=>{
      try{const classified=ReviewQR.classify(field.value);if(!classified.review)throw Error("Use a direct review link or explicit Place ID URL.");
        addCandidate(parent,input.name||input.query||classified.name,classified.review,"Manually supplied link; verify before confirming.");
      }catch(e){status.textContent=e.message;}
    }));
  }
  function loadGoogle(key){
    if(libraryPromise)return libraryPromise;
    libraryPromise=new Promise((resolve,reject)=>{
      let done=false;
      const finish=(err,val)=>{if(done)return;done=true;clearTimeout(timer);delete window.dnawebMapsLoaded;err?reject(err):resolve(val);};
      const timer=setTimeout(()=>finish(Error("Google Maps load timed out; refresh before retrying.")),20000);
      window.dnawebMapsLoaded=async()=>{try{finish(null,await google.maps.importLibrary("places"));}catch(e){finish(Error("Google Places unavailable; check API restrictions and billing."));}};
      const script=elem("script");script.async=true;
      script.src="https://maps.googleapis.com/maps/api/js?key="+encodeURIComponent(key)+"&v=weekly&loading=async&callback=dnawebMapsLoaded";
      script.onerror=()=>finish(Error("Google Maps failed to load."));document.head.append(script);
    });
    return libraryPromise;
  }
  $("lookup").addEventListener("submit",async e=>{
    e.preventDefault();if(busy||searching)return;
    const lines=[...new Set($("businesses").value.split(/\r?\n/).map(x=>x.trim()).filter(Boolean))];
    if(lines.length<1||lines.length>20||lines.some(x=>x.length>512)){status.textContent="Enter 1–20 lines, up to 512 characters each.";return;}
    const key=$("key").value.trim();$("key").value="";
    searching=true;$("find").disabled=true;$("results").replaceChildren();
    try{
      for(const [index,line] of lines.entries()){
        const group=elem("div");group.className="result";group.append(elem("h3",line));$("results").append(group);status.textContent="Finding "+(index+1)+" of "+lines.length+"…";
        try{
          const input=ReviewQR.classify(line);
          if(input.review){addCandidate(group,input.name,input.review,"Direct input; verify the business.");continue;}
          if(!input.query||(!key&&!libraryPromise)){manual(group,input);continue;}
          try{
            const {Place}=await (libraryPromise||loadGoogle(key));
            const {places}=await Place.searchByText({textQuery:input.query,fields:["id","displayName","formattedAddress","googleMapsLinks","websiteURI"],maxResultCount:5});
            group.append(elem("p","Google Maps"));
            if(!places.length){group.append(elem("p","No match found."));manual(group,input);}
            for(const p of places){
              const url=ReviewQR.reviewForPlace(p);if(!url)continue;
              let matches=false;try{matches=!!input.domain&&new URL(p.websiteURI).hostname.replace(/^www\./,"")===input.domain;}catch{}
              addCandidate(group,p.displayName||"Business",url,(p.formattedAddress||"")+(matches?" · Website domain matches":""));
            }
          }catch(e){group.append(elem("p","Automatic lookup unavailable: "+e.message));manual(group,input);}
        }catch(e){group.append(elem("p",e.message));}
      }
      status.textContent="Search finished. Confirm the correct locations.";
    }finally{searching=false;$("find").disabled=false;}
  });
  $("download").addEventListener("click",async()=>{
    if(busy||!selected.size)return;busy=true;renderSelected();
    try{
      const zip=new JSZip(),canvas=elem("canvas");let i=0;
      for(const [url,name] of [...selected]){
        const prefix=String(++i).padStart(2,"0")+"-"+ReviewQR.slug(name);
        ReviewQR.paint(url,canvas);
        zip.file(prefix+".png",canvas.toDataURL("image/png").split(",")[1],{base64:true});
        zip.file(prefix+".svg",ReviewQR.svg(url));
      }
      download(await zip.generateAsync({type:"blob"}),"dnaweb-review-qr-codes.zip");status.textContent="QR ZIP ready.";
    }catch(e){status.textContent="Export failed: "+e.message;}finally{busy=false;renderSelected();}
  });
  $("clear").addEventListener("click",()=>{selected.clear();previewUrl=null;$("preview").hidden=true;renderSelected();});
  $("svg").addEventListener("click",()=>{if(previewUrl)download(new Blob([ReviewQR.svg(previewUrl)],{type:"image/svg+xml"}),ReviewQR.slug($("preview-name").textContent)+".svg");});
  $("print").addEventListener("click",()=>{if(previewUrl)window.print();});
})();
