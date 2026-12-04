(()=>{const url=window.HOPE_FACEBOOK_NEWS_URL,anchor=document.getElementById("posts"),archive=document.getElementById("archive"),query=document.getElementById("query"),filter=document.getElementById("filter");if(!url||!anchor||!archive)return;
const style=document.createElement("style");style.textContent="#archive.hopeFbHasLive #posts,#archive.hopeFbHasLive #livefb,#archive.hopeFbHasLive #mediaWall,#archive.hopeFbHasLive #mediaEmpty,#archive .demoNotice,#archive .v11media,#archive #previewNews{display:none!important}#archive .hopeFbResults[hidden]{display:none!important}.hopeFbCard img{width:100%;aspect-ratio:16/10;object-fit:cover;border-radius:10px}.hopeFbCard p{white-space:pre-wrap;overflow-wrap:anywhere}.hopeFbCard iframe{width:100%;min-height:240px;border:0}.hopeFbCard a{display:inline-block;color:#07578f;font-weight:bold}.hopeFbStatus{color:#526779;font-size:13px}";document.head.append(style);
const section=document.createElement("section"),status=document.createElement("p"),list=document.createElement("div");status.className="hopeFbStatus";status.setAttribute("aria-live","polite");list.className="grid archive hopeFbResults";list.hidden=true;section.append(status,list);anchor.before(section);
const safe=s=>{try{const u=new URL(s);return u.protocol==="https:"?u.href:""}catch{return ""}};
let posts=[],busy=false;function draw(){const q=(query?.value||"").trim().toLowerCase(),f=filter?.value||"all",frag=document.createDocumentFragment();for(const p of posts){const image=safe(p.full_picture),link=safe(p.permalink_url);if(q&&!String(p.message||"").toLowerCase().includes(q))continue;if(f==="video"&&!p.video||f==="photo"&&(!image||p.video)||f==="news"&&p.video)continue;const card=document.createElement("article");card.className="tile hopeFbCard";const date=document.createElement("span");date.className="tag";date.textContent=(p.video?"فيديو • ":"")+String(p.created_time||"").slice(0,10);card.append(date);if(image){const img=document.createElement("img");img.src=image;img.loading="lazy";img.alt="صورة من صفحة نبني الأمل";img.referrerPolicy="no-referrer";card.append(img)}if(p.video&&link){const btn=document.createElement("button");btn.textContent="تشغيل الفيديو";btn.onclick=()=>{const frame=document.createElement("iframe");frame.title="فيديو من صفحة نبني الأمل";frame.allow="autoplay; encrypted-media; picture-in-picture";frame.allowFullscreen=true;frame.src="https://www.facebook.com/plugins/video.php?href="+encodeURIComponent(link)+"&show_text=false&width=500";btn.replaceWith(frame)};card.append(btn)}const body=document.createElement("p");body.textContent=p.message||"منشور من صفحة نبني الأمل";card.append(body);if(link){const a=document.createElement("a");a.href=link;a.target="_blank";a.rel="noopener noreferrer";a.textContent="عرض المنشور الأصلي على فيسبوك ↗";card.append(a)}frag.append(card)}if(!frag.childNodes.length){const p=document.createElement("p");p.textContent="لا توجد منشورات مطابقة.";frag.append(p)}list.replaceChildren(frag)}
query?.addEventListener("input",draw);
filter?.addEventListener("change",draw);

function showFallback(message){
  if(posts.length){
    status.textContent=message+" تُعرض آخر المنشورات التي جرى تحميلها.";
    return;
  }
  archive.classList.remove("hopeFbHasLive");
  list.hidden=true;
  const source=document.createElement("a");
  source.href="https://www.facebook.com/engheshamghouff";
  source.target="_blank";
  source.rel="noopener noreferrer";
  source.textContent="افتح صفحة فيسبوك";
  status.replaceChildren(document.createTextNode(message+" "),source);
}

async function refresh(){
  if(busy)return;
  busy=true;
  if(!posts.length)status.textContent="جاري جلب أحدث الأخبار…";
  try{
    const res=await fetch(url,{credentials:"omit",signal:AbortSignal.timeout(15000)});
    if(!res.ok)throw Error();
    const data=await res.json();
    if(!Array.isArray(data.posts))throw Error();
    const unique=new Map();
    for(const post of data.posts){
      if(typeof post?.id==="string"&&post.id.startsWith("372459786188803_"))unique.set(post.id,post);
    }
    const next=[...unique.values()].sort((a,b)=>Date.parse(b.created_time)-Date.parse(a.created_time));
    if(!next.length){
      showFallback("لا توجد منشورات متاحة من المزامنة حاليًا.");
      return;
    }
    posts=next;
    draw();
    archive.classList.add("hopeFbHasLive");
    list.hidden=false;
    status.textContent="المصدر: صفحة نبني الأمل الرسمية • آخر تحديث: "+new Date().toLocaleString("ar");
  }catch{
    showFallback("تعذّر تحديث الأخبار من فيسبوك مؤقتًا.");
  }finally{
    busy=false;
  }
}

refresh();
setInterval(refresh,900000);
})();
