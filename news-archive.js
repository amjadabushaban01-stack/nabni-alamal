'use strict';
const projectOrigin='https://mdayxgtxannasfmfhnva.supabase.co';
const archiveApiKey='sb_publishable_a7zd4PFpYf2-YtJstDOWtg_KKGJdL0t';
const list=document.getElementById('archiveList');
const statusLine=document.getElementById('archiveStatus');
const more=document.getElementById('more');
const filters=[...document.querySelectorAll('[data-source]')];
const formatDate=new Intl.DateTimeFormat('ar-PS',{dateStyle:'medium',timeZone:'Asia/Gaza'});
const pageSize=12;
const recentStories=fetch('/facebook-media/posts.json', {signal:AbortSignal.timeout(8000)})
  .then(response=>response.ok?response.json():null)
  .then(payload=>(payload?.posts||[]).filter(post=>/^facebook-embed-\d+$/.test(post.id))
    .map(post=>({
      id:post.id, title:post.title, body:post.message, published_at:post.created_time,
      source_url:post.permalink_url, media:[{kind:'image',url:post.full_picture}], pageLink:true
    })))
  .catch(()=>[]);
let source='all', offset=0, run=0;


const galleryDialog=document.getElementById('newsGalleryDialog');
const galleryTitle=document.getElementById('galleryTitle');
const galleryImage=document.getElementById('galleryImage');
const galleryError=document.getElementById('galleryError');
const galleryCounter=document.getElementById('galleryCounter');
const galleryStrip=document.getElementById('galleryStrip');
const galleryPrevious=document.getElementById('galleryPrevious');
const galleryNext=document.getElementById('galleryNext');
let galleryPhotos=[], galleryIndex=0, galleryStory='', galleryTrigger=null, touchX=null;
function photoLabel(title,index){return (title||'صورة الخبر')+' — الصورة '+(index+1);}
function mediaUrl(path){
  return path.startsWith('/facebook-media/')?path:projectOrigin+path;
}
function savedImage(file,title,index){
  const image=document.createElement('img');
  image.src=mediaUrl(file.url);
  image.alt=photoLabel(title,index);
  image.loading='lazy';
  image.decoding='async';
  return image;
}
function displayPhoto(index){
  if(!galleryPhotos.length)return;
  galleryIndex=Math.max(0,Math.min(index,galleryPhotos.length-1));
  galleryError.hidden=true;
  galleryImage.src=mediaUrl(galleryPhotos[galleryIndex].url);
  galleryImage.alt=photoLabel(galleryStory,galleryIndex);
  galleryCounter.textContent='الصورة '+(galleryIndex+1)+' من '+galleryPhotos.length;
  galleryPrevious.disabled=galleryIndex===0;
  galleryNext.disabled=galleryIndex===galleryPhotos.length-1;
  [...galleryStrip.children].forEach((button,i)=>button.setAttribute('aria-current',String(i===galleryIndex)));
  const selected=galleryStrip.children[galleryIndex];
  if(selected)selected.scrollIntoView({block:'nearest',inline:'nearest'});
}
function openGallery(images,title,index,trigger){
  if(!images.length)return;
  galleryPhotos=images;galleryStory=title||'معرض الصور';galleryTrigger=trigger;
  galleryTitle.textContent=galleryStory;
  galleryStrip.replaceChildren(...images.map((file,i)=>{
    const button=document.createElement('button');button.type='button';
    button.setAttribute('aria-label',photoLabel(galleryStory,i));
    button.append(savedImage(file,galleryStory,i));button.addEventListener('click',()=>displayPhoto(i));
    return button;
  }));
  if(!galleryDialog.open)galleryDialog.showModal();
  displayPhoto(index);
  document.getElementById('galleryClose').focus({preventScroll:true});
}
document.getElementById('galleryClose').addEventListener('click',()=>galleryDialog.close());
galleryPrevious.addEventListener('click',()=>displayPhoto(galleryIndex-1));
galleryNext.addEventListener('click',()=>displayPhoto(galleryIndex+1));
galleryImage.addEventListener('error',()=>{galleryError.hidden=false;});
galleryDialog.addEventListener('click',e=>{if(e.target===galleryDialog)galleryDialog.close();});
galleryDialog.addEventListener('close',()=>{
  galleryImage.removeAttribute('src');galleryStrip.replaceChildren();
  galleryTrigger?.focus({preventScroll:true});galleryTrigger=null;galleryPhotos=[];touchX=null;
});
galleryDialog.addEventListener('keydown',e=>{
  if(e.key==='ArrowRight'){e.preventDefault();displayPhoto(galleryIndex-1);}
  if(e.key==='ArrowLeft'){e.preventDefault();displayPhoto(galleryIndex+1);}
});
galleryImage.addEventListener('touchstart',e=>{touchX=e.changedTouches[0].clientX;},{passive:true});
galleryImage.addEventListener('touchend',e=>{
  if(touchX===null)return;
  const delta=e.changedTouches[0].clientX-touchX;touchX=null;
  if(Math.abs(delta)>45)displayPhoto(galleryIndex+(delta>0?1:-1));
},{passive:true});
function galleryButton(images,title,index,cover=false){
  const button=document.createElement('button');
  button.type='button';button.className=cover?'gallery-cover':'gallery-thumb';
  button.setAttribute('aria-label',cover?'فتح معرض صور الخبر ('+images.length+' صورة)':photoLabel(title,index));
  button.setAttribute('aria-haspopup','dialog');
  button.append(savedImage(images[index],title,index));
  if(cover){
    const count=document.createElement('span');count.className='gallery-count';
    count.textContent=images.length===1?'عرض الصورة':'▧ '+images.length+' صورة';
    button.append(count);
  }
  button.addEventListener('click',()=>openGallery(images,title,index,button));
  return button;
}
function buildGallery(images,title){
  const container=document.createElement('section');container.setAttribute('aria-label','معرض صور الخبر');
  const top=document.createElement('div');top.className='gallery-heading';
  const heading=document.createElement('h3');heading.textContent='معرض الصور';
  const count=document.createElement('span');count.textContent=images.length+' صورة';
  top.append(heading,count);
  const grid=document.createElement('div');grid.className='gallery-grid';
  grid.append(...images.map((file,i)=>galleryButton(images,title,i)));
  container.append(top,grid);return container;
}

function archivedCard(story){
  const item=document.createElement('article');
  const heading=document.createElement('h2'); heading.textContent=story.title;
  const date=document.createElement('time'); date.dateTime=story.published_at;
  date.textContent=formatDate.format(new Date(story.published_at));
  item.append(heading,date);
  const saved=(Array.isArray(story.media)?story.media:[]).filter(file=>typeof file?.url==='string'&&
    (file.url.startsWith('/storage/v1/object/public/hope-news-archive/') ||
     (story.pageLink && file.kind==='image' && /^\/facebook-media\/\d+\.webp$/.test(file.url))));
  const images=[...new Map(saved.filter(file=>file.kind==='image').map(file=>[file.url,file])).values()];
  const videos=saved.filter(file=>file.kind==='video');
  if(images.length)item.append(galleryButton(images,story.title,0,true));
  for(const file of videos){
    const video=document.createElement('video');video.src=projectOrigin+file.url;
    video.controls=true;video.playsInline=true;video.preload='none';item.append(video);
  }
  if(story.body||images.length){
    const details=document.createElement('details');
    const label=document.createElement('summary');label.textContent=images.length?'اقرأ الخبر وشاهد الصور':'اقرأ الخبر';
    const contents=document.createElement('div');contents.className='story-details';
    if(story.body){const p=document.createElement('p');p.textContent=story.body;contents.append(p);}
    if(images.length)contents.append(buildGallery(images,story.title));
    details.append(label,contents);item.append(details);
  }
  if(story.media_pending){
    const pending=document.createElement('p');pending.textContent='بعض الوسائط ما زالت متاحة من المصدر الأصلي.';item.append(pending);
  }
  const link=document.createElement('a');
  const original=new URL(story.source_url);
  if(original.protocol==='https:' && ['engheshamghouf.com','facebook.com','www.facebook.com','m.facebook.com'].includes(original.hostname)){
    link.href=original.href;link.target='_blank';link.rel='noopener noreferrer';
    link.textContent=story.pageLink?'صفحة الفريق على فيسبوك ↗':'المصدر الأصلي ↗';item.append(link);
  }
  return item;
}
async function load(){
  const current=++run;
  more.disabled=true;
  statusLine.textContent='جارٍ تحميل الأخبار…';
  try{
    const query=new URLSearchParams({select:'id,source,title,body,published_at,source_url,media,media_pending',
      order:'published_at.desc,id.desc',limit:String(pageSize),offset:String(offset)});
    if(source!=='all')query.set('source','eq.'+source);
    const response=await fetch(projectOrigin+'/rest/v1/hope_public_news_archive?'+query,{headers:{apikey:archiveApiKey}});
    if(!response.ok)throw Error('Archive unavailable');
    const stories=await response.json();
    const local=source==='all'||source==='facebook'?await recentStories:[];
    if(run!==current)return;
    if(offset===0){
      document.getElementById('archiveFallback')?.setAttribute('hidden','');
      const archivedDates=new Set(stories.map(story=>Date.parse(story.published_at)));
      const combined=[...stories,...local.filter(story=>!archivedDates.has(Date.parse(story.published_at)))];
      combined.sort((a,b)=>Date.parse(b.published_at)-Date.parse(a.published_at));
      list.replaceChildren(...combined.map(archivedCard));
    }else{
      const localDates=new Set(local.map(story=>Date.parse(story.published_at)));
      list.append(...stories.filter(story=>!localDates.has(Date.parse(story.published_at))).map(archivedCard));
    }
    offset+=stories.length;
    more.hidden=stories.length<pageSize;
    statusLine.textContent=list.childElementCount?'':'لا توجد أخبار محفوظة من هذا المصدر بعد.';
  }catch{
    const local=offset===0 && (source==='all'||source==='facebook')?await recentStories:[];
    if(run===current){
      if(local.length){
        document.getElementById('archiveFallback')?.setAttribute('hidden','');
        list.replaceChildren(...local.map(archivedCard));
      }
      statusLine.textContent=local.length?'تظهر أحدث الأخبار المحفوظة. تعذّر تحميل باقي الأرشيف.':
        'تعذّر تحميل الأرشيف. حاول تحديث الصفحة.';
    }
  }finally{
    if(run===current)more.disabled=false;
  }
}
for(const button of filters)button.addEventListener('click',()=>{
  for(const option of filters)option.setAttribute('aria-pressed',String(option===button));
  source=button.dataset.source;offset=0;list.replaceChildren();load();
});
more.addEventListener('click',load);
load();
