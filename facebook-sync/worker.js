const PAGE = "372459786188803";
export default {
 async fetch(request, env) {
  const url = new URL(request.url);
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
