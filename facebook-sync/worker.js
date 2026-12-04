const PAGE = "372459786188803";
export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/stats") return facebookStats(request, env);
  if (url.pathname !== "/news" || request.method !== "GET") return new Response("Not found",{status:404});
  const origin = request.headers.get("Origin");
  const allowed = (env.ALLOWED_ORIGINS || "https://nabni-alamal.onrender.com").split(",").map(x=>x.trim());
  if(origin && !allowed.includes(origin)) return new Response("Forbidden",{status:403});
  const headers = {"Content-Type":"application/json; charset=utf-8","Access-Control-Allow-Origin":origin || allowed[0],"Vary":"Origin","Cache-Control":"public, max-age=60"};
  try {
   if(!env.FACEBOOK_PAGE_ACCESS_TOKEN) throw Error("not configured");
   const api = new URL("https://graph.facebook.com/v27.0/"+PAGE+"/posts");
   api.searchParams.set("fields","id,message,created_time,full_picture,permalink_url,attachments{media_type,type,url}");
   api.searchParams.set("limit","25");
   const res = await fetch(api,{headers:{Authorization:"Bearer "+env.FACEBOOK_PAGE_ACCESS_TOKEN}});
   if(!res.ok) throw Error("upstream unavailable");
   const payload=await res.json();
   if(!Array.isArray(payload.data)) throw Error("invalid response");
   const posts=payload.data.filter(p=>typeof p.id==="string" && p.id.startsWith(PAGE+"_")).map(p=>({id:p.id,message:p.message||"",created_time:p.created_time,full_picture:p.full_picture||"",permalink_url:p.permalink_url||"",video:(p.attachments?.data||[]).some(a=>/video|reel/i.test((a.media_type||"")+" "+(a.type||"")))}));
   return new Response(JSON.stringify({posts}),{headers});
  } catch {return new Response(JSON.stringify({error:"News temporarily unavailable"}),{status:503,headers:{...headers,"Cache-Control":"no-store"}});}
 }
};

async function facebookStats(request, env) {
  const origin = request.headers.get('Origin');
  const allowed = (env.ALLOWED_ORIGINS || 'https://nabni-alamal.onrender.com').split(',').map(value=>value.trim());
  if (origin && !allowed.includes(origin)) return new Response('Forbidden', {status:403});

  const headers = {
    'Content-Type':'application/json',
    'Access-Control-Allow-Origin':origin || allowed[0],
    'Access-Control-Allow-Methods':'GET, OPTIONS',
    'Access-Control-Allow-Headers':'Authorization',
    'Cache-Control':'private, no-store',
    'Vary':'Origin'
  };
  const respond = (value, status=200) => new Response(JSON.stringify(value), {status,headers});
  if (request.method==='OPTIONS') return new Response(null,{status:204,headers});
  if (request.method!=='GET') return respond({error:'method_not_allowed'},405);
  const authorization=request.headers.get('Authorization');
  if (!/^Bearer [A-Za-z0-9._-]+$/.test(authorization || '')) return respond({error:'sign_in_required'},401);

  try {
    const access=new URL('https://mdayxgtxannasfmfhnva.supabase.co/rest/v1/hope_staff');
    access.search=new URLSearchParams({select:'role',role:'eq.admin',enabled:'is.true',limit:'1'});
    const auth=await fetch(access,{headers:{authorization,apikey:'sb_publishable_a7zd4PFpYf2-YtJstDOWtg_KKGJdL0t'},signal:AbortSignal.timeout(8000)});
    if (!auth.ok) return respond({error:'access_denied'},auth.status===401?401:403);
    const roles=await auth.json();
    if (!Array.isArray(roles)||roles[0]?.role!=='admin') return respond({error:'access_denied'},403);
  } catch {
    return respond({error:'access_unavailable'},503);
  }
  if (!env.FACEBOOK_PAGE_ACCESS_TOKEN) return respond({error:'facebook_not_configured'},503);

  const days=Number(new URL(request.url).searchParams.get('days'))===7?7:28;
  const until=Math.floor(Date.now()/1000);
  const since=until-days*86400;
  async function graph(path, params) {
    const url=new URL('https://graph.facebook.com/v27.0/'+PAGE+path);
    url.search=new URLSearchParams(params);
    try {
      const result=await fetch(url,{headers:{Authorization:'Bearer '+env.FACEBOOK_PAGE_ACCESS_TOKEN},signal:AbortSignal.timeout(12000)});
      return result.ok?await result.json():null;
    } catch {
      return null;
    }
  }
  const [page,insights,posts]=await Promise.all([
    graph('',{fields:'followers_count'}),
    graph('/insights',{metric:'page_media_view',period:'day',since,until}),
    graph('/posts',{fields:'id,reactions.limit(0).summary(true),comments.limit(0).summary(true)',limit:'25'})
  ]);
  const numeric=value=>Number.isSafeInteger(value)&&value>=0?value:null;
  const metrics=insights?.data?.find(metric=>metric.name==='page_media_view')?.values;
  const daily=Array.isArray(metrics)?metrics.map(v=>numeric(v.value)).filter(v=>v!==null):[];
  const recent=Array.isArray(posts?.data)?posts.data.filter(p=>String(p?.id).startsWith(PAGE+'_')):null;
  const total=field=>{
    const counts=recent?.map(post=>numeric(post[field]?.summary?.total_count));
    return counts?.length&&counts.every(count=>count!==null)?counts.reduce((sum,count)=>sum+count,0):null;
  };
  const followers=numeric(page?.followers_count);
  const views=daily.length?daily.reduce((sum,count)=>sum+count,0):null;
  const reactions=total('reactions'), comments=total('comments');
  if ([followers,views,reactions,comments].every(value=>value===null)) return respond({error:'facebook_metrics_unavailable'},503);
  return respond({followers,views,reactions,comments,posts:recent?.length??null,days,updated_at:new Date().toISOString()});
}
