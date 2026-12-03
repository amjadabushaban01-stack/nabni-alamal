'use strict';
const supabaseUrl='https://mdayxgtxannasfmfhnva.supabase.co';
const publishableKey="sb_publishable_a7zd4PFpYf2-YtJstDOWtg_KKGJdL0t";
const sessionKey='hope-render-auth-v1';
const q=id=>document.getElementById(id);
const roles={
  admin:['مدير الموقع','أدر حسابات العاملين واعتمد صلاحياتهم.'],
  secretary:['السكرتير','تم اعتماد دخولك بصفة سكرتير. ربط سجل الدوام والمهام المشترك ببوابة Render قيد التطوير.'],
  employee:['الموظف','تم اعتماد حسابك. ستظهر السجلات المخصّصة لك عند ربطها بالبوابة.'],
  developer:['مطوّر الموقع','استخدم مساحة التطوير لحفظ ملاحظات الإصدار ومتابعة التغييرات التقنية.'],
  caseworker:['موظف الكفالات','تم اعتماد دخولك بصفة موظف الكفالات.'],
  publisher:['ناشر المحتوى','تم اعتماد دخولك بصفة ناشر محتوى.'],
  finance:['المحاسب','تم اعتماد دخولك بصفة محاسب.']
};
let session;
let chatMessages=[];
let chatRequest=0;
let chatStorageKey=null;
let chatContext;
const portalView=new URLSearchParams(location.search).get('view')||'dashboard';
const embeddedChat=portalView==='chat';
const caseKind=({orphans:'الأيتام',missing:'أبناء المفقودين'})[portalView];
if(embeddedChat) document.body.classList.add('chat-embedded');
function say(message){q('notice').textContent=message;}
function saveSession(value){
  session=value?.access_token&&value?.refresh_token?value:null;
  if(session) sessionStorage.setItem(sessionKey,JSON.stringify(session));
  else sessionStorage.removeItem(sessionKey);
}
async function call(path,{method='GET',body,token,preferences}={}){
  const response=await fetch(supabaseUrl+path,{method,headers:{
    apikey:publishableKey,...(token?{Authorization:'Bearer '+token}:{}),
    ...(body?{'Content-Type':body instanceof Blob?body.type:'application/json'}:{}),...(preferences?{Prefer:preferences}:{})
  },body:body instanceof Blob?body:body?JSON.stringify(body):undefined});
  const data=response.status===204?null:await response.json();
  if(!response.ok) throw Object.assign(Error('تعذّر تنفيذ الطلب.'),{status:response.status,code:data?.error_code||data?.code||data?.error});
  return data;
}
async function secured(path,options={}){
  try {return await call(path,{...options,token:session?.access_token});}
  catch(error){
    if(error.status!==401||!session?.refresh_token) throw error;
    try {
      const next=await call('/auth/v1/token?grant_type=refresh_token',{method:'POST',body:{refresh_token:session.refresh_token}});
      saveSession(next);
    } catch(refreshError){saveSession(null);await route();throw refreshError;}
    return call(path,{...options,token:session.access_token});
  }
}
function bind(name,fn,warning='تعذّر تنفيذ الطلب. حاول مجددًا.'){
  const form=q(name);
  form.onsubmit=async event=>{
    event.preventDefault();
    const button=event.submitter;
    button.disabled=true;
    say('');
    try {await fn(Object.fromEntries(new FormData(form)));}
    catch(error){say(error.code==='23505'?'هذا البريد معتمد مسبقًا.':warning);}
    finally {button.disabled=false;}
  };
}
async function listGrants(){
  const grants=await secured('/rest/v1/hope_access_grants?select=email,role,user_id&order=email');
  const rows=grants.map(grant=>{
    const node=document.createElement('li');
    node.textContent=grant.email+' · '+roles[grant.role][0]+' · '+(grant.user_id?'مفعّل':'بانتظار التفعيل');
    return node;
  });
  q('grants').replaceChildren(...rows);
}
async function route(){
  for(const id of ['signedOut','signedIn','accounts','technical','adminLink','development-chat','sponsorshipCases']) q(id).hidden=true;
  q('embeddedAccess').hidden=true;
  q('portalNavigation').hidden=true;
  q('portalNavigation').replaceChildren();
  q('portalDashboard').hidden=true;
  q('caseEntry').reset();
  q('caseSearch').reset();
  q('caseRecords').replaceChildren();
  clearCaseProfile();
  q('caseStatus').textContent='';
  if(!session){
    document.dispatchEvent(new CustomEvent('hope:portal-role',{detail:null}));
    if(embeddedChat){
      q('embeddedMessage').textContent='سجّل الدخول بحساب المدير أو المطوّر لفتح المحادثة.';
      q('embeddedAccess').hidden=false;
    } else q('signedOut').hidden=false;
    return;
  }
  const role=await secured('/rest/v1/rpc/hope_activate_access',{method:'POST',body:{}});
  if(embeddedChat){
    if(role==='admin'||role==='developer'){
      q('development-chat').hidden=false;
      await openChat();
    } else {
      q('embeddedMessage').textContent='مساعد التطوير متاح لحسابات المدير والمطوّر.';
      q('embeddedAccess').hidden=false;
    }
    return;
  }
  q('signedIn').hidden=false;
  const links=[['dashboard','الرئيسية']];
  if(role==='admin'||role==='caseworker') links.push(['orphans','الأيتام'],['missing','أبناء المفقودين']);
  if(role==='admin') links.push(['camps','المخيمات'],['attendance','الحضور والغياب'],['diaries','اليوميات'],['payroll','الرواتب والسلف'],['deliveries','تسليم المساعدات'],['accounts','حسابات الفريق']);
  if(role==='admin'||role==='developer') links.push(['technical','التطوير'],['chat','مساعد التطوير']);
  for(const [key,label] of links){const link=document.createElement('a');link.href='/login.html?view='+key;link.textContent=label;if(key===portalView)link.setAttribute('aria-current','page');q('portalNavigation').append(link)}
  q('portalNavigation').hidden=false;
  q('portalDashboard').hidden=portalView!=='dashboard';
  document.dispatchEvent(new CustomEvent('hope:portal-role',{detail:role}));
  q('roleTitle').textContent=roles[role]?.[0]||'حساب بانتظار الاعتماد';
  q('roleDescription').textContent=roles[role]?.[1]||'اطلب من المدير اعتماد بريدك وتحديد دورك، ثم سجّل الدخول مجددًا.';
  if(role==='admin'||role==='caseworker'){
    caseCanEdit=role==='admin';
    if(caseKind){q('sponsorshipCases').hidden=false;q('caseEntry').elements.kind.value=caseKind;q('caseEntry').elements.kind.closest('label').hidden=true;q('caseHeading').textContent='استمارات '+caseKind;listCases().catch(showCaseError);}
  }
  if(role==='admin'){
    q('accounts').hidden=portalView!=='accounts';
    q('adminLink').hidden=false;
    if(portalView==='accounts') await listGrants();
  }
  if((role==='developer'||role==='admin')&&portalView==='technical'){
    const rows=await secured('/rest/v1/hope_workspaces?area=eq.design&select=payload');
    q('designForm').elements.notes.value=rows[0]?.payload?.technicalNotes||'';
    q('technical').hidden=false;
    
  }
}
const casePath='/rest/v1/hope_cases';
const portraitPath='/storage/v1/object';
const photoContentTypes={'image/jpeg':'jpg','image/png':'png','image/webp':'webp'};
const profileLabels=Object.fromEntries(Array.from(q('caseEntry').elements)
  .filter(field=>field.name&&field.labels?.length)
  .map(field=>[field.name,field.labels[0].firstChild.textContent.trim()]));
let activeCase;
let caseCanEdit=false;
function clearCaseProfile(){
  activeCase=undefined;
  q('caseProfile').hidden=true;
  q('casePhotoForm').reset();
  q('casePhotoForm').hidden=true;
  q('casePortrait').hidden=true;
  q('casePortrait').removeAttribute('src');
  q('caseProfileFields').replaceChildren();
}
async function showCaseProfile(id){
  clearCaseProfile();
  const profile=q('caseProfile');
  profile.dataset.requestedCase=id;
  const [record]=await secured(casePath+'?id=eq.'+id+'&select=id,kind,identity,status,data,photo_path');
  if(!record||q('sponsorshipCases').hidden||profile.dataset.requestedCase!==id) return;
  activeCase=record.id;
  q('caseProfileName').textContent=record.data.childName||'ملف الكفالة';
  q('caseProfileMeta').textContent=[record.kind,caseStates[record.status],record.id].join(' · ');
  const fields={identity:record.identity,...record.data};
  for(const [key,label] of Object.entries(profileLabels)){
    if(key==='kind'||key==='childName'||!fields[key]) continue;
    const title=document.createElement('dt');
    title.textContent=label;
    const value=document.createElement('dd');
    value.textContent=fields[key];
    q('caseProfileFields').append(title,value);
  }
  profile.hidden=false;
  q('casePhotoForm').hidden=!caseCanEdit||Boolean(record.photo_path);
  q('caseProfileName').focus();
  if(record.photo_path){
    const signed=await secured(portraitPath+'/sign/hope-private/'+record.photo_path,{
      method:'POST',body:{expiresIn:60}
    });
    if(activeCase!==id) return;
    q('casePortrait').src=supabaseUrl+'/storage/v1'+signed.signedURL;
    q('casePortrait').hidden=false;
  }
}
const caseStates={pending:'قيد المراجعة',approved:'معتمد',rejected:'مرفوض',archived:'مؤرشف'};
function normalizeDigits(value){
  return value.trim().replace(/[٠-٩۰-۹]/g,digit=>String(digit.charCodeAt(0)%16));
}
function showCaseError(error){
  q('caseStatus').textContent=error.code==='23505'
    ?'يوجد طلب مسجّل مسبقًا بهذا الرقم. ابحث عنه في السجل.'
    :'تعذّر تنفيذ الطلب. تحقّق من الاتصال والصلاحيات وحاول مجددًا.';
}
async function listCases(identity=''){
  const query=new URLSearchParams({select:'id,created_at,kind,status,data->>childName',order:'created_at.desc',limit:'1000'});
  if(identity) query.set('identity','eq.'+identity);
  if(caseKind)query.set('kind','eq.'+caseKind);
  const rows=await secured(casePath+'?'+query);
  if(q('sponsorshipCases').hidden) return;
  const entries=rows.map(row=>{
    const item=document.createElement('li');
    const date=new Date(row.created_at).toLocaleDateString('ar-PS',{timeZone:'Asia/Gaza'});
    const open=document.createElement('button');
    open.className='alt';
    open.type='button';
    open.textContent=row.childName||'ملف الكفالة';
    open.onclick=()=>showCaseProfile(row.id).catch(showCaseError);
    item.append(open,' '+[row.kind,caseStates[row.status],date].join(' · '));
    return item;
  });
  if(entries.length===0){
    const empty=document.createElement('li');
    empty.textContent='لا توجد طلبات مطابقة.';
    entries.push(empty);
  }
  q('caseRecords').replaceChildren(...entries);
}
function bindCaseForm(id,submit){
  const form=q(id);
  form.addEventListener('submit',async event=>{
    event.preventDefault();
    const button=form.querySelector('button');
    button.disabled=true;
    q('caseStatus').textContent='';
    try {await submit(Object.fromEntries(new FormData(form)),form);}
    catch(error){showCaseError(error);}
    finally {button.disabled=false;}
  });
}
bindCaseForm('caseEntry',async ({kind,identity,...fields},form)=>{
  const data=Object.fromEntries(Object.entries(fields).map(([name,value])=>[name,value.trim()]).filter(([,value])=>value));
  if(!data.childName){
    q('caseStatus').textContent='أدخل اسم الطفل.';
    return;
  }
  for(const key of ['fatherIdentity','motherIdentity','guardianIdentity','phone']){
    if(data[key]) data[key]=normalizeDigits(data[key]);
  }
  const [record]=await secured(casePath+'?select=id',{
    method:'POST',preferences:'return=representation',body:{kind,identity:normalizeDigits(identity),data}
  });
  form.reset();
  if(caseKind)form.elements.kind.value=caseKind;
  q('caseStatus').textContent='تم حفظ الطلب. رقم المرجع '+record.id;
  try {await listCases(normalizeDigits(identity));}
  catch {q('caseStatus').textContent+=' تعذّر تحديث السجل.';}
});
bindCaseForm('caseSearch',({identity})=>listCases(normalizeDigits(identity)));
bindCaseForm('casePhotoForm',async ({portrait})=>{
  const id=activeCase;
  if(!id||!caseCanEdit) return;
  const user=await secured('/auth/v1/user');
  if(!user?.id)return;
  if(!photoContentTypes[portrait.type]||portrait.size===0||portrait.size>5*1024*1024){
    q('caseStatus').textContent='اختر صورة JPEG أو PNG أو WebP لا يتجاوز حجمها 5 ميغابايت.';
    return;
  }
  const path=user.id+'/'+id+'/'+crypto.randomUUID()+'.'+photoContentTypes[portrait.type];
  await secured(portraitPath+'/hope-private/'+path,{method:'POST',body:portrait});
  const updated=await secured(casePath+'?id=eq.'+id+'&photo_path=is.null&select=id',{
    method:'PATCH',preferences:'return=representation',body:{photo_path:path}
  });
  if(updated.length!==1) throw Error('تعذّر ربط الصورة بالملف.');
  q('caseStatus').textContent='تم حفظ الصورة الشخصية.';
  if(activeCase===id) await showCaseProfile(id);
});
bind('loginForm',async data=>{
  const value=data.identity.trim();
  const identity=value.includes('@')?{email:value.toLowerCase()}:{phone:value};
  const result=await call('/auth/v1/token?grant_type=password',{method:'POST',body:{...identity,password:data.password}});
  saveSession(result);
  q('loginForm').reset();
  await route();
},'تعذّر الدخول. تحقق من بيانات الحساب وتأكيد البريد أولًا.');
bind('signupForm',async data=>{
  const redirect=encodeURIComponent(location.origin+'/login.html');
  const result=await call('/auth/v1/signup?redirect_to='+redirect,{method:'POST',body:{email:data.email.trim().toLowerCase(),password:data.password}});
  if(result.access_token){
    saveSession(result);
    await route();
  } else say('إذا كان البريد قابلًا للتفعيل، سيصلك رابط لتأكيده. افحص البريد غير المرغوب فيه.');
  q('signupForm').reset();
  q('signupForm').hidden=true;
},'تعذّر بدء تفعيل البريد. تحقق من عنوان البريد وحاول مجددًا.');
bind('grantForm',async data=>{
  await secured('/rest/v1/hope_access_grants',{method:'POST',body:{email:data.email.trim().toLowerCase(),role:data.role}});
  q('grantForm').reset();
  await listGrants();
  say('تم اعتماد البريد والدور.');
});
bind('designForm',async data=>{
  const rows=await secured('/rest/v1/hope_workspaces?area=eq.design&select=payload');
  await secured('/rest/v1/hope_workspaces?on_conflict=area',{method:'POST',preferences:'resolution=merge-duplicates',body:{
    area:'design',payload:{...rows[0]?.payload,technicalNotes:data.notes},updated_at:new Date().toISOString()
  }});
  say('تم حفظ ملاحظات التطوير.');
});
const chatPath='/functions/v1/hope-development-chat';
function persistChat(){
  if(!chatStorageKey) return;
  try{
    localStorage.setItem(chatStorageKey,JSON.stringify({
      messages:chatMessages.slice(-60),
      draft:q('chatForm').elements.message.value
    }));
  }catch {}
}
async function openChat(){
  q('chatForm').hidden=false;
  q('sendChat').disabled=true;
  try{
    if(!chatStorageKey){
      const user=await secured('/auth/v1/user');
      chatStorageKey='hope-development-chat:'+user.id;
      const saved=JSON.parse(localStorage.getItem(chatStorageKey)||'{}');
      if(Array.isArray(saved.messages)){
        chatMessages=saved.messages.filter(message=>['user','assistant'].includes(message?.role)&&typeof message.content==='string').slice(-60);
      }
      if(typeof saved.draft==='string') q('chatForm').elements.message.value=saved.draft.slice(0,8000);
      renderChat();
    }
  }catch {}
  loadProjectContext();
  await prepareChat();
}
async function loadProjectContext(){
  const box=q('projectContextBody');
  if(chatContext) return;
  try{
    const result=await fetch('/supabase/functions/hope-development-chat/project-context.json');
    if(!result.ok) throw Error('Context unavailable');
    chatContext=await result.json();
    const element=(tag,text)=>{
      const node=document.createElement(tag);
      node.textContent=text;
      return node;
    };
    box.replaceChildren(element('p',chatContext.baseline),element('p',chatContext.deployment));
    for(const [title,values] of [['الأقسام',chatContext.areas],['ملفات المشروع',chatContext.files],['حالة الربط والصلاحيات',chatContext.constraints]]){
      const list=document.createElement('ul');
      for(const value of values) list.append(element('li',Array.isArray(value)?value.join(' · '):value));
      box.append(element('h3',title),list);
    }
  }catch {box.textContent='تعذّر تحميل مرجع المشروع.';}
}
function showChatStatus(message){q('chatStatus').textContent=message;}
function renderChat(){
  const items=chatMessages.map(message=>{
    const item=document.createElement('li');
    item.dataset.role=message.role;
    const title=document.createElement('strong');
    title.textContent=message.role==='user'?'أنت':'المساعد';
    item.append(title,document.createTextNode(message.content));
    return item;
  });
  const list=q('chatMessages');
  list.replaceChildren(...items);
  list.scrollTop=list.scrollHeight;
}
function resetChat(){
  chatRequest++;
  chatMessages=[];
  q('chatForm').reset();
  showChatStatus('');
  renderChat();
}
async function prepareChat(){
  q('sendChat').disabled=true;
  q('chatSetup').hidden=true;
  showChatStatus('جارٍ التحقق من اتصال المساعد…');
  try{
    const state=await secured(chatPath,{method:'POST',body:{action:'status'}});
    q('sendChat').disabled=!state.configured;
    q('chatSetup').hidden=state.configured;
    showChatStatus(state.configured?'':'مساعد التطوير بانتظار إعداد مفتاح OpenAI API.');
  }catch {showChatStatus('تعذّر التحقق من اتصال المساعد. حدّث الصفحة للمحاولة مجددًا.');}
}
q('chatForm').onsubmit=async event=>{
  event.preventDefault();
  const input=q('chatForm').elements.message;
  const button=event.submitter;
  const message=input.value.trim();
  if(!message||button.disabled) return;
  const request=++chatRequest;
  const pending={role:'user',content:message};
  const context=[...chatMessages.slice(-10),pending];
  chatMessages.push(pending);
  renderChat();
  input.value='';
  button.disabled=true;
  showChatStatus('المساعد يكتب الآن…');
  try{
    const result=await secured(chatPath,{method:'POST',body:{messages:context}});
    if(request!==chatRequest) return;
    chatMessages.push({role:'assistant',content:result.text.slice(0,8000)});
    persistChat();
    renderChat();
    showChatStatus('');
  }catch(error){
    if(request!==chatRequest) return;
    chatMessages.pop();
    renderChat();
    if(!input.value) input.value=message;
    persistChat();
    showChatStatus(error.code==='openai_not_configured'?'يلزم إعداد مفتاح OpenAI API.':'تعذّر الحصول على رد. حاول مجددًا.');
  }finally{button.disabled=false;}
};
q('clearChat').onclick=()=>{
  if((chatMessages.length||q('chatForm').elements.message.value)&&!confirm('هل تريد مسح المحادثة الحالية من هذا المتصفح؟')) return;
  resetChat();
  persistChat();
};
q('retryChat').onclick=prepareChat;
q('chatForm').elements.message.oninput=persistChat;
q('chatFile').onchange=async event=>{
  const file=event.target.files[0];
  event.target.value='';
  if(!file) return;
  if(file.size>64000) {showChatStatus('اختر ملفًا نصيًا أصغر، أو الصق المقتطف المطلوب.');return;}
  const field=q('chatForm').elements.message;
  try{
    const text=await file.text();
    if(text.includes(String.fromCharCode(0))) throw Error('Not text');
    const combined=[field.value,'الملف: '+file.name,text].filter(Boolean).join('\n\n');
    if(combined.length>8000){showChatStatus('الطلب مع المقتطف يتجاوز 8000 حرف. الصق الجزء المعني فقط.');return;}
    field.value=combined;
    persistChat();
    field.focus();
  }catch {showChatStatus('تعذّر قراءة المقتطف النصي.');}
};
q('exportChat').onclick=()=>{
  const content=chatMessages.map(message=>(message.role==='user'?'أنت':'المساعد')+'\n'+message.content).join('\n\n');
  const draft=q('chatForm').elements.message.value;
  if(!content&&!draft){showChatStatus('المحادثة فارغة.');return;}
  const url=URL.createObjectURL(new Blob([content,draft?'\n\nمسودة\n'+draft:''],{type:'text/plain;charset=utf-8'}));
  const download=document.createElement('a');
  download.href=url;
  download.download='nabni-alamal-development-chat.txt';
  download.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
q('signupToggle').onclick=()=>{q('signupForm').hidden=!q('signupForm').hidden;};
q('logout').onclick=async ()=>{
  try {await secured('/auth/v1/logout',{method:'POST',body:{}});}catch{}
  persistChat();
  chatStorageKey=null;
  resetChat();
  saveSession(null);
  say('تم تسجيل الخروج.');
  await route();
};
q('googleLogin').onclick=()=>{
  location.assign(supabaseUrl+'/auth/v1/authorize?provider=google&redirect_to='+encodeURIComponent(location.origin+'/login.html'));
};
async function start(){
  const fragment=new URLSearchParams(location.hash.slice(1));
  if(fragment.has('access_token')||fragment.has('error')){
    history.replaceState(null,'',location.pathname);
    if(fragment.has('access_token')){
      const auth={access_token:fragment.get('access_token'),refresh_token:fragment.get('refresh_token')};
      await call('/auth/v1/user',{token:auth.access_token});
      saveSession(auth);
    } else say('تعذّر تأكيد الدخول. اطلب رابط تفعيل جديدًا.');
  } else {
    try {session=JSON.parse(sessionStorage.getItem(sessionKey)||'null');}
    catch {saveSession(null);}
  }
  await route();
  if(embeddedChat) return;
  const settings=await call('/auth/v1/settings');
  q('googleLogin').hidden=!settings.external?.google;
  if(settings.external?.phone) q('identityLabel').textContent='البريد الإلكتروني أو الهاتف الدولي';
  q('signupToggle').hidden=!!settings.disable_signup;
}
start().catch(()=>{if(!embeddedChat) q('signedOut').hidden=false;say('تعذّر إكمال الاتصال. حدّث الصفحة للمحاولة مجددًا.');});
