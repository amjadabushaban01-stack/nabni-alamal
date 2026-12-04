'use strict';
function openDevelopmentChat(){location.assign('/login.html?view=chat-full')}
(async()=>{
  const params=new URLSearchParams(location.search);
  const backend='https://mdayxgtxannasfmfhnva.supabase.co';
  const apiKey="sb_publishable_a7zd4PFpYf2-YtJstDOWtg_KKGJdL0t";
  const allowed=new Set(['overview','import','manage','ai','hopeAdmin','builder','hopeTasks','hr','organization','settings','attendance','hfArchive']);
  if(location.hash==='#staff-admin'&&params.get('admin-embed')!=='1'){location.replace('/login.html?view=dashboard');return}
  if(params.get('admin-embed')!=='1'){
    if(document.getElementById('site')&&['/','/index.html'].includes(location.pathname)){
      fetch(backend+'/rest/v1/rpc/hope_record_site_view',{
        method:'POST',credentials:'omit',keepalive:true,
        headers:{apikey:apiKey,'Content-Type':'application/json'},body:'{}'
      }).catch(()=>{});
    }
    for(const link of document.querySelectorAll('#site a[href="/login.html?view=beneficiary"]')){
      if(link.textContent.trim()!=='تسجيل ودخول المستفيدين') continue;
      const register=link.cloneNode(false);
      register.href='/login.html?view=beneficiary-register';
      register.textContent='تسجيل مستفيد جديد';
      link.textContent='تسجيل دخول المستفيد';
      link.before(register);
    }
    return;
  }
  const section=params.get('section');
  if(!allowed.has(section)||window.parent===window){location.replace('/login.html?view=dashboard');return}
  try{
    const {access_token}=JSON.parse(sessionStorage.getItem('hope-render-auth-v1')||'{}');
    if(!access_token)throw Error();
    const response=await fetch(backend+'/rest/v1/rpc/hope_activate_access',{method:'POST',headers:{apikey:apiKey,Authorization:'Bearer '+access_token,'Content-Type':'application/json'},body:'{}'});
    if(!response.ok||(await response.json())!=='admin')throw Error();
    openAdmin();tab(section);
    const style=document.createElement('style');style.textContent='#admin .side{display:none!important}#admin{display:block!important;min-height:100vh}#admin .main{width:100%!important;margin:0!important;padding:16px!important}#admin .main>.spread{display:none!important}';document.head.append(style);
    if(section==='hopeTasks'&&typeof htRender==='function')htRender();
    if(section==='attendance'&&typeof attRender==='function')attRender();
    if(section==='hfArchive'&&typeof hfRender==='function')hfRender();
  }catch{document.body.replaceChildren();const p=document.createElement('p');p.textContent='هذه الأداة تتطلب حساب مدير معتمداً. عد إلى لوحة الإدارة المركزية.';document.body.append(p)}
})();