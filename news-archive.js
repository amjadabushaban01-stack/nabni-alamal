'use strict';
const projectOrigin='https://mdayxgtxannasfmfhnva.supabase.co';
const archiveApiKey='sb_publishable_a7zd4PFpYf2-YtJstDOWtg_KKGJdL0t';
const list=document.getElementById('archiveList');
const statusLine=document.getElementById('archiveStatus');
const more=document.getElementById('more');
const filters=[...document.querySelectorAll('[data-source]')];
const formatDate=new Intl.DateTimeFormat('ar-PS',{dateStyle:'medium',timeZone:'Asia/Gaza'});
const pageSize=12;
let source='all', offset=0, run=0;

function archivedCard(story){
  const item=document.createElement('article');
  const heading=document.createElement('h2'); heading.textContent=story.title;
  const date=document.createElement('time'); date.dateTime=story.published_at;
  date.textContent=formatDate.format(new Date(story.published_at));
  item.append(heading,date);
  const saved=story.media.filter(file=>typeof file?.url==='string'&&
    file.url.startsWith('/storage/v1/object/public/hope-news-archive/'));
  const images=saved.filter(file=>file.kind==='image');
  const videos=saved.filter(file=>file.kind==='video');
  const showImage=file=>{
    const image=document.createElement('img');image.src=projectOrigin+file.url;
    image.alt=story.title;image.loading='lazy';return image;
  };
  if(images.length)item.append(showImage(images[0]));
  for(const file of videos){
    const video=document.createElement('video');video.src=projectOrigin+file.url;
    video.controls=true;video.playsInline=true;video.preload='none';item.append(video);
  }
  if(story.body||images.length>1){
    const details=document.createElement('details');
    const label=document.createElement('summary');label.textContent='اقرأ الخبر وشاهد الصور';
    details.append(label);
    if(story.body){const p=document.createElement('p');p.textContent=story.body;details.append(p);}
    for(const image of images.slice(1))details.append(showImage(image));
    item.append(details);
  }
  if(story.media_pending){
    const pending=document.createElement('p');pending.textContent='بعض الوسائط ما زالت متاحة من المصدر الأصلي.';item.append(pending);
  }
  const link=document.createElement('a');
  const original=new URL(story.source_url);
  if(original.protocol==='https:' && ['engheshamghouf.com','facebook.com','www.facebook.com','m.facebook.com'].includes(original.hostname)){
    link.href=original.href;link.target='_blank';link.rel='noopener noreferrer';
    link.textContent='المصدر الأصلي ↗';item.append(link);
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
    if(run!==current)return;
    if(offset===0)document.getElementById('archiveFallback')?.setAttribute('hidden','');
    list.append(...stories.map(archivedCard));
    offset+=stories.length;
    more.hidden=stories.length<pageSize;
    statusLine.textContent=offset?'':'لا توجد أخبار محفوظة من هذا المصدر بعد.';
  }catch{
    if(run===current)statusLine.textContent='تعذّر تحميل الأرشيف. حاول تحديث الصفحة.';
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
