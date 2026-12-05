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
  deputy:['نائب المدير','تابع سجل الحضور والغياب واستمارات الأيتام.'],
  caseworker:['موظف الكفالات','تم اعتماد دخولك بصفة موظف الكفالات.'],
  publisher:['ناشر المحتوى','تم اعتماد دخولك بصفة ناشر محتوى.'],
  finance:['المحاسب','تم اعتماد دخولك بصفة محاسب.']
};
let session;
let dashboardRun=0;
let chatMessages=[];
let chatRequest=0;
let chatStorageKey=null;
let chatContext;
const portalView=new URLSearchParams(location.search).get('view')||'dashboard';
const phoneManagerActivation=portalView==='activate-phone-admin';
const beneficiaryView=portalView==='beneficiary'||portalView==='beneficiary-register';
const beneficiaryPath='/rest/v1/hope_beneficiary_requests';
if(beneficiaryView){
  document.title='بوابة المستفيدين | نبني الأمل';
  q('portalBrand').textContent='نبني الأمل | بوابة المستفيدين';
  q('loginHeading').textContent='دخول المستفيدين';
  q('loginInstructions').textContent='سجّل الدخول بالبريد الإلكتروني، أو أنشئ حسابًا جديدًا لتقديم طلب ومتابعته.';
  q('beneficiaryEntry').hidden=true;
  q('signupToggle').textContent='إنشاء حساب جديد';
  q('signupEmailLabel').textContent='البريد الإلكتروني';
  q('generateBeneficiaryPassword').hidden=false;
}
const embeddedChat=portalView==='chat';
const siteModules={"site-content":["manage","إدارة الأخبار والوسائط"],"site-design":["builder","محرر الموقع والأقسام"],"site-settings":["settings","إعدادات الموقع"],"site-import":["import","استيراد أرشيف فيسبوك"],"site-ai":["ai","استوديو المحتوى"],"site-campaigns":["hopeAdmin","الحملات والتقارير"],"site-tasks":["hopeTasks","المهام والتكليفات"],"site-team":["hr","إدارة الفريق"],"site-org":["organization","الهيكل التنظيمي"],"legacy-cases":["hfArchive","الأرشيف المحلي القديم"],"legacy-attendance":["attendance","الدوام المحلي القديم"]};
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
  const payload=await response.text();
  const data=payload?JSON.parse(payload):null;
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
function bind(name,fn,warning='تعذّر تنفيذ الطلب. حاول مجددًا.',report=say){
  const form=q(name);
  form.onsubmit=async event=>{
    event.preventDefault();
    const button=event.submitter;
    button.disabled=true;
    report('');
    try {await fn(Object.fromEntries(new FormData(form)));}
    catch(error){report(error.code==='23505'?'هذا البريد معتمد مسبقًا.':warning);}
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
  document.body.classList.remove('hope-impact-overview');
  q('impactDashboard').hidden=true;
  q('portalDashboardIntro').hidden=false;
  for(const id of ['signedOut','signedIn','accounts','technical','adminLink','development-chat','sponsorshipCases','beneficiaryPortal','beneficiaryReview','managementAudit','siteBackup','phoneManagerActivation','phoneManagerProfile','reliefReports']) q(id).hidden=true;
  q('embeddedAccess').hidden=true;
  q('portalNavigation').hidden=true;
  q('portalNavigation').replaceChildren();
  q('portalDashboard').hidden=true;
  q('siteAdminModule').hidden=true;q('siteAdminFrame').removeAttribute('src');
  q('beneficiaryReviewList').replaceChildren();
  q('beneficiaryRequests').replaceChildren();
  q('phoneManagerCode').textContent='';
  q('issuePhoneManagerForm').reset();
  q('phoneManagerProfileForm').reset();
  q('phoneManagerActivationForm').reset();
  q('siteBackupForm').reset();
  q('siteBackupStatus').textContent='';
  q('beneficiaryRequest').reset();
  q('beneficiarySubmitStatus').textContent='';
  if(beneficiaryView) syncBeneficiaryProgram();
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
    } else {
      q('signedOut').hidden=phoneManagerActivation;
      q('phoneManagerActivation').hidden=!phoneManagerActivation;
      if(portalView==='beneficiary-register') q('signupForm').hidden=false;
    }
    return;
  }
  if(beneficiaryView){
    q('roleTitle').textContent='حساب المستفيد';
    q('roleDescription').textContent='قدّم طلب التسجيل وتابع قرار الإدارة.';
    q('signedIn').hidden=false;
    q('beneficiaryPortal').hidden=false;
    await listBeneficiaryRequests().catch(()=>say('تعذّر تحميل طلباتك. حاول تحديث القائمة.'));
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
  q('beneficiaryAccountLink').hidden=Boolean(role);
  const links=[['dashboard','الرئيسية']];
  if(role==='deputy') links.push(['attendance','الحضور والغياب'],['orphans','الأيتام']);
  if(role==='admin'||role==='caseworker') links.push(['orphans','الأيتام'],['missing','أبناء المفقودين']);
  if(role==='admin') links.push(['relief-reports','تقارير المشاريع الإغاثية'],['backup','النسخ الاحتياطي'],['audit','سجل العمليات'],['beneficiary-review','طلبات المستفيدين'],['bulk-import','استيراد الاستمارات'],['camps','المخيمات'],['attendance','الحضور والغياب'],['diaries','اليوميات'],['payroll','الرواتب والسلف'],['deliveries','تسليم المساعدات'],['accounts','حسابات الفريق']);
  if(role==='admin'&&session.user?.email?.endsWith('@hope-phone.invalid')) links.push(['phone-profile','حسابي']);
  if(role==='admin')for(const [key,value] of Object.entries(siteModules))links.push([key,value[1]]);
  if(role==='admin'||role==='developer') links.push(['technical','التطوير'],['chat-full','مساعد التطوير']);
  for(const [key,label] of links){const link=document.createElement('a');link.href='/login.html?view='+key;link.textContent=label;if(key===portalView)link.setAttribute('aria-current','page');q('portalNavigation').append(link)}
  q('portalNavigation').hidden=false;
  q('portalDashboard').hidden=portalView!=='dashboard';
  if(portalView==='dashboard'){
    if(role==='admin'&&typeof openImpactDashboard==='function') openImpactDashboard();
    loadDashboard(role);
  }
  document.dispatchEvent(new CustomEvent('hope:portal-role',{detail:role}));
  hopeExtendedTools(role);
  q('roleTitle').textContent=roles[role]?.[0]||'حساب بانتظار الاعتماد';
  q('roleDescription').textContent=roles[role]?.[1]||'إذا كنت مستفيدًا، افتح بوابة المستفيدين. لتفعيل حساب فريق، اطلب من المدير اعتماد بريدك.';
  if(role==='admin'||role==='caseworker'||(role==='deputy'&&portalView==='orphans')){
    caseCanEdit=role==='admin';
    if(caseKind){q('sponsorshipCases').hidden=false;q('caseEntry').elements.kind.value=caseKind;q('caseEntry').elements.kind.closest('label').hidden=true;q('caseHeading').textContent='استمارات '+caseKind;listCases().catch(showCaseError);}
  }
  if(role==='admin'){
    q('accounts').hidden=portalView!=='accounts';
    q('adminLink').hidden=true;
    if(Object.hasOwn(siteModules,portalView)){const [section,label]=siteModules[portalView];q('siteAdminTitle').textContent=label;q('siteAdminModule').hidden=false;q('siteAdminFrame').src='/?admin-embed=1&section='+encodeURIComponent(section);}
    if(portalView==='accounts') await listGrants();
    if(portalView==='phone-profile'){
      const user=await secured('/auth/v1/user');
      if(user?.email?.endsWith('@hope-phone.invalid')){
        q('phoneManagerProfileForm').elements.name.value=user.user_metadata?.full_name||'';
        q('phoneManagerProfile').hidden=false;
      }
    }
    if(portalView==='relief-reports') {
      q('reliefReports').hidden=false;
      await openReliefReports();
    }
    if(portalView==='backup') q('siteBackup').hidden=false;
    if(portalView==='audit'){
      q('managementAudit').hidden=false;
      await loadManagementAudit().catch(()=>say('تعذّر تحميل سجل العمليات.'));
    }
    if(portalView==='beneficiary-review'){
      q('beneficiaryReview').hidden=false;
      await listBeneficiaryRequests(true).catch(()=>say('تعذّر تحميل طلبات المستفيدين.'));
    }
  }
  if((role==='developer'||role==='admin')&&portalView==='chat-full'){q('development-chat').hidden=false;await openChat();}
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
let activeRecord=null;
let caseCanEdit=false;
function clearCaseProfile(){
  activeCase=undefined;activeRecord=null;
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
  activeCase=record.id;activeRecord=record;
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
  const query=new URLSearchParams({select:'id,created_at,kind,status,data->>childName',order:'created_at.desc,id.asc',limit:'1000'});
  if(identity) query.set('identity','eq.'+identity);
  if(caseKind)query.set('kind','eq.'+caseKind);
  const rows=[];for(let offset=0;;offset+=1000){query.set('offset',String(offset));const batch=await secured(casePath+'?'+query);rows.push(...batch);if(batch.length<1000)break;}
  if(q('sponsorshipCases').hidden) return;
  const entries=rows.map(row=>{
    const item=document.createElement('li');
    const date=new Date(row.created_at).toLocaleDateString('ar-PS',{timeZone:'Asia/Gaza'});
    const open=document.createElement('button');
    open.className='alt';
    open.type='button';
    open.textContent=row.childName||'ملف الكفالة';
    open.onclick=()=>showCaseProfile(row.id).catch(showCaseError);
    const print=document.createElement('button');print.type='button';print.className='alt';print.textContent='طباعة الاستمارة';print.onclick=()=>printIndividual(row.id);item.append(open,' '+[row.kind,caseStates[row.status],date].join(' · '),' ',print);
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
function printWindow(){const w=window.open('','_blank');if(!w){q('caseStatus').textContent='اسمح بفتح نافذة الطباعة.';return null;}w.opener=null;w.document.documentElement.dir='rtl';w.document.documentElement.lang='ar';const style=w.document.createElement('style');style.textContent='@page{size:A4;margin:12mm}body{font:13px/1.6 Tahoma,Arial,sans-serif;color:#183550}h1{text-align:center;font-size:22px}h2{text-align:center;font-size:17px}table{width:100%;border-collapse:collapse}td,th{border:1px solid #7890a0;padding:6px;overflow-wrap:anywhere}th{background:#e5edf5}tr{break-inside:avoid}thead{display:table-header-group}img{width:30mm;height:38mm;object-fit:contain;float:left;margin:0 10px 12px}small{display:block;margin:14px 0}';w.document.head.append(style);return w}
function printText(w,tag,text,parent=w.document.body){const n=w.document.createElement(tag);n.textContent=text;parent.append(n);return n}
function printTable(w,headers,rows){const t=w.document.createElement('table');const h=t.createTHead().insertRow();for(const s of headers)printText(w,'th',s,h);const b=t.createTBody();for(const row of rows){const tr=b.insertRow();for(const v of row)printText(w,'td',String(v??'—'),tr)}w.document.body.append(t)}
function printHeader(w,title){w.document.title=title;printText(w,'h1','جمعية نبني الأمل للتنمية الاجتماعية');printText(w,'h2',title);printText(w,'small','وثيقة داخلية — تاريخ الطباعة: '+new Date().toLocaleDateString('ar-PS'))}
async function printIndividual(id){if(!session||q('sponsorshipCases').hidden)return;const w=printWindow();if(!w)return;try{const [r]=await secured(casePath+'?id=eq.'+encodeURIComponent(id)+'&select=id,kind,identity,status,data,photo_path');if(!r||r.kind!==caseKind)throw Error();printHeader(w,'استمارة كفالة — '+r.kind);if(r.photo_path){try{const s=await secured(portraitPath+'/sign/hope-private/'+r.photo_path,{method:'POST',body:{expiresIn:60}});const image=w.document.createElement('img');image.alt='الصورة الشخصية';image.src=supabaseUrl+'/storage/v1'+s.signedURL;w.document.body.append(image);await image.decode();}catch{printText(w,'small','تعذر تحميل الصورة الشخصية.')}}else printText(w,'small','الصورة الشخصية غير مرفقة');const values={...r.data,identity:r.identity};const fields=Object.entries(profileLabels).filter(([k])=>k!=='kind');printTable(w,['البيان','التفاصيل'],fields.map(([k,l])=>[l,values[k]||'—']).concat([['حالة الطلب',caseStates[r.status]||r.status]]));printText(w,'small','توقيع الموظف: __________________     اعتماد الإدارة: __________________');w.focus();w.print()}catch{w.close();q('caseStatus').textContent='تعذر تجهيز الاستمارة للطباعة.'}}
q('printCaseProfile').onclick=()=>{if(activeCase)printIndividual(activeCase)};
q('printAllCases').onclick=async()=>{if(!session||!caseKind||q('sponsorshipCases').hidden)return;const w=printWindow();if(!w)return;try{const rows=[];for(let offset=0;;offset+=500){const p=new URLSearchParams({select:'identity,status,data',kind:'eq.'+caseKind,order:'created_at.desc,id.asc',limit:'500',offset:String(offset)});const b=await secured(casePath+'?'+p);rows.push(...b);if(b.length<500)break;}printHeader(w,'كشف '+caseKind);printText(w,'small','إجمالي السجلات: '+rows.length);printTable(w,['م','اسم الطفل','رقم الهوية','الميلاد','اسم الأم','التواصل','الحالة'],rows.map((r,i)=>[i+1,r.data.childName,r.identity,r.data.birthDate,r.data.motherName,r.data.phone,caseStates[r.status]||r.status]));w.focus();w.print()}catch{w.close();q('caseStatus').textContent='تعذر تجهيز الكشف.'}};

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
function localManagerPhone(value){
  const number=normalizeDigits(value).replace(/[\s()-]/g,'').replace(/^\+?9705/,'05');
  return /^05[0-9]{8}$/.test(number)?number:'';
}
function managerAlias(number){return number+'@hope-phone.invalid';}
function validManagerPassword(value){
  return value.length>=12&&new TextEncoder().encode(value).length<=72&&/[0-9]/.test(value)&&/[^0-9]/.test(value);
}
bind('issuePhoneManagerForm',async ({phone})=>{
  const number=localManagerPhone(phone);
  q('phoneManagerCode').textContent='';
  if(!number){say('أدخل رقم هاتف محليًا صحيحًا.');return;}
  const code=await secured('/rest/v1/rpc/hope_issue_manager_activation',{method:'POST',body:{manager_phone:number}});
  q('phoneManagerCode').textContent=code;
},'تعذّر إصدار الرمز. تحقق من الرقم وأن الحساب بانتظار التفعيل.');
bind('phoneManagerActivationForm',async ({phone,name,code,password,confirmation})=>{
  const number=localManagerPhone(phone);
  if(!number||password!==confirmation||!validManagerPassword(password)){
    say('تحقق من الرقم وتطابق كلمة المرور. اختر 12 خانة على الأقل تتضمن حروفًا أو رموزًا وأرقامًا.');
    return;
  }
  await call('/rest/v1/rpc/hope_activate_phone_manager',{method:'POST',body:{
    manager_phone:number,setup_code:code.trim().toLowerCase(),new_password:password,display_name:name
  }});
  const result=await call('/auth/v1/token?grant_type=password',{method:'POST',body:{email:managerAlias(number),password}});
  saveSession(result);
  location.replace('/login.html?view=dashboard');
},'تعذّر التفعيل. تحقق من الرمز وصلاحيته، أو جرّب تسجيل الدخول إذا اكتمل التفعيل.');
bind('phoneManagerProfileForm',async ({name,password})=>{
  if(password&&!validManagerPassword(password)){say('كلمة المرور الجديدة تحتاج 12 خانة على الأقل، مع أرقام وحروف أو رموز.');return;}
  await secured('/auth/v1/user',{method:'PUT',body:{data:{full_name:name.trim()},...(password?{password}:{})}});
  q('phoneManagerProfileForm').elements.password.value='';
  say('تم حفظ بيانات الحساب.');
},'تعذّر حفظ بيانات الحساب.');
bind('loginForm',async data=>{
  const value=data.identity.trim();
  const number=localManagerPhone(value);
  const identity=value.includes('@')?{email:value.toLowerCase()}:
    number&&!beneficiaryView?{email:managerAlias(number)}:{phone:value};
  const result=await call('/auth/v1/token?grant_type=password',{method:'POST',body:{...identity,password:data.password}});
  saveSession(result);
  q('loginForm').reset();
  await route();
},'تعذّر الدخول. تحقق من بيانات الحساب وتأكيد البريد أولًا.');
bind('signupForm',async data=>{
  const redirect=encodeURIComponent(location.origin+'/login.html'+(beneficiaryView?'?view=beneficiary':''));
  if(beneficiaryView) sessionStorage.setItem('hope-beneficiary-confirmation','1');
  const result=await call('/auth/v1/signup?redirect_to='+redirect,{method:'POST',body:{email:data.email.trim().toLowerCase(),password:data.password}});
  if(result.access_token){
    saveSession(result);
    await route();
  } else say('إذا كان البريد قابلًا للتفعيل، سيصلك رابط لتأكيده. افحص البريد غير المرغوب فيه.');
  q('signupForm').reset();
  q('signupForm').elements.password.type='password';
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
    const pendingBeneficiary=sessionStorage.getItem('hope-beneficiary-confirmation');
    sessionStorage.removeItem('hope-beneficiary-confirmation');
    if(pendingBeneficiary&&!beneficiaryView&&fragment.get('type')==='signup'){
      location.replace('/login.html?view=beneficiary'+location.hash);
      return;
    }
    history.replaceState(null,'',location.pathname+location.search);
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
  q('googleLogin').hidden=beneficiaryView||!settings.external?.google;
  if(!beneficiaryView) q('identityLabel').textContent='البريد الإلكتروني أو رقم الهاتف';
  q('signupToggle').hidden=!!settings.disable_signup;
  if(settings.disable_signup) q('signupForm').hidden=true;
  if(beneficiaryView&&settings.disable_signup&&!session) say('إنشاء الحسابات متوقف مؤقتًا. يمكنك تسجيل الدخول بحسابك الحالي.');
}
const beneficiaryForm=q('beneficiaryRequest');
const beneficiaryGroups=[
  ['البرنامج وبيانات الطفل',['kind','childName','identity','birthDate','gender','livingWith']],
  ['بيانات الأب',['fatherName','fatherIdentity','missingDate','missingCircumstances','fatherDeathDate']],
  ['بيانات الأم',['motherName','motherIdentity']],
  ['بيانات الحاضن والتواصل',['guardianName','guardianIdentity','guardianRelationship','phone']],
  ['معلومات إضافية',['notes']]
];
const familyIdentityFields=['fatherIdentity','motherIdentity','guardianIdentity'];
function syncBeneficiaryProgram(){
  const orphan=beneficiaryForm.elements.kind.value==='الأيتام';
  for(const [key,hidden] of [['missingDate',orphan],['missingCircumstances',orphan],['fatherDeathDate',!orphan]]){
    const input=beneficiaryForm.elements[key];
    input.disabled=hidden;
    input.closest('label').hidden=hidden;
  }
}
if(beneficiaryView){
  for(const [heading,names] of beneficiaryGroups){
    const group=document.createElement('fieldset');
    group.className='applicationGroup';
    const legend=document.createElement('legend');
    legend.textContent=heading;
    group.append(legend);
    for(const name of names){
      const label=q('caseEntry').elements[name].closest('label').cloneNode(true);
      const field=label.querySelector('[name]');
      if(familyIdentityFields.includes(name)) field.pattern='[0-9٠-٩۰-۹]{9}';
      if(['childName','guardianName'].includes(name)) field.minLength=3;
      if(['guardianName','phone'].includes(name)) field.required=true;
      group.append(label);
    }
    q('beneficiaryFields').append(group);
  }
  beneficiaryForm.elements.kind.addEventListener('change',syncBeneficiaryProgram);
  syncBeneficiaryProgram();
}

function beneficiaryApplicationDetails(row){
  const details=document.createElement('details');
  details.className='applicationDetails';
  const summary=document.createElement('summary');
  summary.textContent='عرض الاستمارة';
  const list=document.createElement('dl');
  const values={...row.details,identity:row.identity,guardianName:row.guardian_name,phone:row.phone};
  for(const [key,label] of Object.entries(profileLabels)){
    if(['kind','childName'].includes(key)||!values[key]) continue;
    const term=document.createElement('dt');
    term.textContent=label;
    const description=document.createElement('dd');
    description.textContent=values[key];
    list.append(term,description);
  }
  details.append(summary,list);
  if(row.photo_path){
    const button=document.createElement('button');
    button.type='button';
    button.className='alt';
    button.textContent='عرض صورة الطفل';
    button.onclick=async()=>{
      button.disabled=true;
      try {
        const path=row.photo_path.split('/').map(encodeURIComponent).join('/');
        const signed=await secured(portraitPath+'/sign/hope-private/'+path,{method:'POST',body:{expiresIn:60}});
        const image=document.createElement('img');
        image.alt='صورة الطفل الشخصية';
        image.src=supabaseUrl+'/storage/v1'+signed.signedURL;
        await image.decode();
        if(button.isConnected) button.replaceWith(image);
      } catch {
        button.textContent='تعذّر عرض الصورة. أعد المحاولة';
        button.disabled=false;
      }
    };
    details.append(button);
  }
  return details;
}
async function listBeneficiaryRequests(review=false){
  const root=q(review?'beneficiaryReviewList':'beneficiaryRequests');
  const params=new URLSearchParams({
    select:'id,kind,identity,child_name,guardian_name,phone,decision,details,photo_path',
    order:review?'created_at.asc,id.asc':'created_at.desc,id.desc',
    limit:'50'
  });
  if(review) params.set('decision','eq.pending');
  else {
    const user=await secured('/auth/v1/user');
    params.set('applicant_id','eq.'+user.id);
  }
  const rows=await secured(beneficiaryPath+'?'+params);
  if(!session) return;
  const decisions={pending:'بانتظار المراجعة',accepted:'أُحيل إلى سجل الكفالات',rejected:'مرفوض'};
  root.replaceChildren();
  for(const row of rows){
    const item=document.createElement('li');
    item.textContent=[row.child_name,row.kind,review?row.identity:decisions[row.decision]].join(' · ');
    item.append(beneficiaryApplicationDetails(row));
    if(review){
      const actions=document.createElement('div');
      actions.className='buttons';
      for(const [accept,label] of [[true,'إحالة إلى سجل الكفالات'],[false,'رفض الطلب']]){
        const button=document.createElement('button');
        button.textContent=label;
        button.onclick=async()=>{
          if(!confirm(label+'؟')) return;
          for(const control of actions.children) control.disabled=true;
          try {
            await secured('/rest/v1/rpc/hope_review_beneficiary_request',{method:'POST',body:{request_id:row.id,accept_request:accept}});
            item.remove();
            say('تم حفظ القرار.');
            await listBeneficiaryRequests(true);
          } catch(error){
            say(error.code==='23505'?'لهذه الهوية استمارة في السجل. راجعها قبل اتخاذ القرار.':'تعذّر تحديث المراجعة. أعد فتح القائمة.');
          } finally {
            for(const control of actions.children) control.disabled=false;
          }
        };
        actions.append(button);
      }
      item.append(actions);
    }
    root.append(item);
  }
  if(!rows.length){
    const empty=document.createElement('li');
    empty.textContent=review?'لا توجد طلبات بانتظار المراجعة.':'لا توجد طلبات مسجلة بعد.';
    root.append(empty);
  }
}
function reportBeneficiarySubmission(message){
  q('beneficiarySubmitStatus').textContent=message;
}
bind('beneficiaryRequest',async ({kind,identity,childName,guardianName,phone,photo,...fields})=>{
  const report=reportBeneficiarySubmission;
  const contact=normalizeDigits(phone).replace(/[\s()-]/g,'');
  if(!/^\+?[0-9]{7,15}$/.test(contact)){report('أدخل رقم هاتف صحيحًا.');return;}
  if(childName.trim().length<3||guardianName.trim().length<3){report('تحقّق من اسم الطفل واسم الحاضن.');return;}
  const details=Object.fromEntries(Object.entries(fields)
    .map(([name,value])=>[name,familyIdentityFields.includes(name)?normalizeDigits(value):value.trim()])
    .filter(([,value])=>value));
  if(photo.name&&(!Object.hasOwn(photoContentTypes,photo.type)||photo.size===0||photo.size>5000000)){
    report('اختر صورة JPG أو PNG أو WebP حتى 5 ميغابايت.');
    return;
  }

  report(photo.name?'جارٍ رفع الصورة وحفظ الاستمارة…':'جارٍ حفظ الاستمارة…');
  let path=null;
  if(photo.name){
    const user=await secured('/auth/v1/user');
    path='beneficiary/'+user.id+'/'+crypto.randomUUID()+'.'+photoContentTypes[photo.type];
    try {
      await secured(portraitPath+'/hope-private/'+path,{method:'POST',body:photo});
    } catch {
      report('تعذّر رفع الصورة. تأكد من الاتصال وحاول مجددًا.');
      return;
    }
  }
  try {
    await secured('/rest/v1/rpc/hope_submit_full_beneficiary_request',{method:'POST',body:{
      request_kind:kind,request_identity:normalizeDigits(identity),
      request_child:childName,request_guardian:guardianName,request_phone:contact,
      request_details:details,request_photo:path
    }});
  } catch(error){
    if(path&&session){
      await secured(portraitPath+'/hope-private',{method:'DELETE',body:{prefixes:[path]}}).catch(()=>{});
    }
    if(error.code==='23505'){report('سبق أن أرسلت طلبًا لهذه الهوية من حسابك.');return;}
    if(['22023','22008','22007','23514'].includes(error.code)){
      report('تحقّق من التواريخ وأرقام الهويات والصورة المرفقة.');
      return;
    }
    throw error;
  }
  beneficiaryForm.reset();
  syncBeneficiaryProgram();
  report('تم إرسال الاستمارة للمراجعة.');
  await listBeneficiaryRequests().catch(()=>report('تم إرسال الاستمارة. حدّث قائمة طلباتك لعرضها.'));
},'تعذّر إرسال الطلب. تحقّق من تأكيد بريدك والاتصال وحاول مجددًا.',reportBeneficiarySubmission);
q('refreshBeneficiaryRequests').onclick=()=>listBeneficiaryRequests().catch(()=>say('تعذّر تحميل طلباتك.'));
q('generateBeneficiaryPassword').onclick=()=>{
  const field=q('signupForm').elements.password;
  const bytes=crypto.getRandomValues(new Uint8Array(16));
  field.value='A!7'+Array.from(bytes,byte=>byte.toString(16).padStart(2,'0')).join('');
  field.type='text';
  field.focus();
  field.select();
};
start().catch(()=>{if(!embeddedChat) q('signedOut').hidden=false;say('تعذّر إكمال الاتصال. حدّث الصفحة للمحاولة مجددًا.');});

const backupEncoder=new TextEncoder();
async function encryptSiteBackup(data, phrase){
  const salt=crypto.getRandomValues(new Uint8Array(16));
  const iv=crypto.getRandomValues(new Uint8Array(12));
  const iterations=600000;
  const secret=await crypto.subtle.importKey('raw',backupEncoder.encode(phrase),'PBKDF2',false,['deriveKey']);
  const key=await crypto.subtle.deriveKey({name:'PBKDF2',salt,iterations,hash:'SHA-256'},
    secret,{name:'AES-GCM',length:256},false,['encrypt']);
  const header=backupEncoder.encode(JSON.stringify({
    format:'hope-site-encrypted-v1',salt:Array.from(salt),iv:Array.from(iv),iterations
  })+'\n');
  const payload=backupEncoder.encode(JSON.stringify(data));
  const encrypted=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:header},key,payload);
  return new Blob([header,encrypted],{type:'application/octet-stream'});
}
function encodeBackupFile(blob){
  return new Promise((resolve,reject)=>{
    const reader=new FileReader();
    reader.onerror=()=>reject(reader.error);
    reader.onload=()=>resolve(reader.result.split(',',2)[1]);
    reader.readAsDataURL(blob);
  });
}
function reportSiteBackup(message){q('siteBackupStatus').textContent=message;}
bind('siteBackupForm',async ({phrase,confirmation})=>{
  if(phrase.length<16||phrase!==confirmation){reportSiteBackup('أدخل عبارة من 16 خانة على الأقل وتأكد من تطابقها.');return;}
  q('siteBackupForm').reset();
  reportSiteBackup('جارٍ تجهيز السجلات والملفات الخاصة…');
  let backup;
  try {
    backup=await secured('/rest/v1/rpc/hope_export_site_backup',{method:'POST',body:{}});
  } catch(error){
    if(error.code==='54000'){reportSiteBackup('حجم النسخة يتجاوز حد المتصفح. استخدم أداة النسخ من الخادم.');return;}
    throw error;
  }
  let total=0;
  for(const [index,file] of backup.files.entries()){
    if(!session||q('siteBackup').hidden)return;
    reportSiteBackup('جارٍ تنزيل الملفات الخاصة ('+(index+1)+' / '+backup.files.length+')…');
    const path=file.path.split('/').map(encodeURIComponent).join('/');
    const signed=await secured(portraitPath+'/sign/hope-private/'+path,{method:'POST',body:{expiresIn:60}});
    const response=await fetch(supabaseUrl+'/storage/v1'+signed.signedURL,{cache:'no-store'});
    if(!response.ok)throw Error('Private file unavailable');
    const blob=await response.blob();
    total+=blob.size;
    if(total>40000000){reportSiteBackup('حجم الصور تجاوز حد المتصفح. استخدم أداة النسخ من الخادم.');return;}
    file.content_type=blob.type;
    file.content_base64=await encodeBackupFile(blob);
  }
  reportSiteBackup('جارٍ تشفير النسخة…');
  const blob=await encryptSiteBackup(backup,phrase);
  if(!session||q('siteBackup').hidden)return;
  const url=URL.createObjectURL(blob);
  const link=document.createElement('a');
  link.href=url;
  link.download='nabni-alamal-'+new Date(backup.created_at).toISOString().slice(0,10)+'.hopebackup';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(()=>URL.revokeObjectURL(url),60000);
  reportSiteBackup('تم تجهيز النسخة المشفّرة وطلب تنزيلها. تحقق من مجلد التنزيلات.');
},'تعذّر إنشاء النسخة. تحقّق من اتصالك وصلاحية حساب المدير، ثم حاول مجددًا.',reportSiteBackup);

const auditTables={
  hope_cases:'الكفالات',hope_beneficiary_requests:'طلبات المستفيدين',hope_staff:'الموظفون',
  hope_access_grants:'اعتماد الحسابات',hope_camps_v14:'المخيمات',hope_attendance_v14:'الدوام',
  hope_diaries_v14:'اليوميات',hope_payroll_v14:'الرواتب',hope_deliveries_v14:'المساعدات',hope_workspaces:'إعدادات الإدارة'
};
async function loadManagementAudit(){
  const rows=await secured('/rest/v1/hope_audit_events?select=occurred_at,actor_id,source_table,action&order=id.desc&limit=50');
  const labels={insert:'إضافة',update:'تعديل',delete:'حذف',approve:'اعتماد',reject:'رفض',archive:'أرشفة',refer:'إحالة'};
  const list=q('managementAuditList');
  list.replaceChildren();
  for(const row of rows){
    const item=document.createElement('li');
    const date=new Date(row.occurred_at).toLocaleString('ar-PS',{timeZone:'Asia/Gaza'});
    item.textContent=[date,auditTables[row.source_table]||row.source_table,labels[row.action]||row.action,row.actor_id||'عملية آلية'].join(' · ');
    list.append(item);
  }
  if(!rows.length) list.textContent='لا توجد عمليات مسجلة بعد.';
}
q('refreshManagementAudit').onclick=()=>loadManagementAudit().catch(()=>say('تعذّر تحميل سجل العمليات.'));

function addManagementSummary(root){
  const form=document.createElement('form');
  const heading=document.createElement('h3');
  heading.textContent='إحصائيات الإدارة';
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Gaza',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());
  const date=Object.fromEntries(today.map(part=>[part.type,part.value]));
  for(const [name,label,value] of [['start','من تاريخ',date.year+'-'+date.month+'-01'],['end','إلى تاريخ',date.year+'-'+date.month+'-'+date.day]]){
    const wrapper=document.createElement('label');
    wrapper.textContent=label;
    const input=document.createElement('input');
    input.type='date';input.name=name;input.value=value;input.required=true;
    wrapper.append(input);form.append(wrapper);
  }
  const button=document.createElement('button');button.textContent='عرض الإحصائيات';form.append(button);
  const status=document.createElement('p');status.setAttribute('role','status');
  const list=document.createElement('ul');
  root.append(heading,form,status,list);
  const refresh=async()=>{
    const {start,end}=Object.fromEntries(new FormData(form));
    if(start>end){status.textContent='حدّد نطاق تاريخ صحيحًا.';return;}
    button.disabled=true;status.textContent='جارٍ التحميل…';
    try{
      const result=await secured('/rest/v1/rpc/hope_management_summary',{method:'POST',body:{start_date:start,end_date:end}});
      list.replaceChildren();
      const counts=[
        ['المخيمات',result.camps,'camps'],['الأسر المسجلة في المخيمات',result.households,'camps'],
        ['الموظفون النشطون',result.staff,'accounts'],['الطلبات الجديدة خلال الفترة',result.new_requests,'beneficiary-review'],
        ['الطلبات المعلقة حاليًا',result.pending_requests,'beneficiary-review'],['عمليات تسليم المساعدات خلال الفترة',result.deliveries,'deliveries'],
        ...Object.entries(result.attendance).map(([key,total])=>['الدوام · '+({present:'حضور',absent:'غياب',leave:'إجازة'}[key]||key),total,'attendance'])
      ];
      for(const [label,value,view] of counts){
        const item=document.createElement('li');const link=document.createElement('a');
        link.href='/login.html?view='+view;link.textContent=label+' — '+Number(value).toLocaleString('ar-PS');
        item.append(link);list.append(item);
      }
      status.textContent='';
    }catch{status.textContent='تعذّر تحميل إحصائيات الإدارة.';}
    finally{button.disabled=false;}
  };
  form.onsubmit=event=>{event.preventDefault();refresh();};
  refresh();
}

async function loadDashboard(role){
 const run=++dashboardRun, root=q('portalDashboard');
 root.querySelector('#hopeStats')?.remove();
 if(!['admin','caseworker'].includes(role))return;
 const panel=document.createElement('div');panel.id='hopeStats';root.append(panel);
 if(role==='admin') addManagementSummary(panel);
 const msg=document.createElement('p');msg.textContent='جاري تحميل إحصائيات الكفالات…';panel.append(msg);
 const grid=document.createElement('div');grid.style.cssText='display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:12px';panel.append(grid);
 try{
 const counts={orphans:0,missing:0,pending:0,approved:0,rejected:0,archived:0};
 for(let offset=0;;offset+=500){
 const params=new URLSearchParams({select:'kind,status',order:'id.asc',limit:'500',offset:String(offset)});
 const rows=await secured(casePath+'?'+params);
 if(!Array.isArray(rows))throw Error();
 for(const row of rows){if(row.kind==='الأيتام')counts.orphans++;if(row.kind==='أبناء المفقودين')counts.missing++;if(Object.hasOwn(counts,row.status)&&!['orphans','missing'].includes(row.status))counts[row.status]++;}
 if(rows.length<500)break;
 }
 if(run!==dashboardRun||!session||root.hidden||!panel.isConnected)return;
 msg.textContent='إحصائيات الكفالات المتاحة حسب صلاحيات حسابك';
 for(const [label,value,view] of [['إجمالي الكفالات',counts.orphans+counts.missing],['الأيتام',counts.orphans,'orphans'],['أبناء المفقودين',counts.missing,'missing'],['قيد المراجعة',counts.pending],['معتمدة',counts.approved],['مرفوضة',counts.rejected],['مؤرشفة',counts.archived]]){
 const card=document.createElement(view?'a':'div');if(view)card.href='/login.html?view='+view;
 card.style.cssText='display:flex;flex-direction:column;gap:8px;padding:16px;background:#eff6fc;color:#102d50;border:1px solid #d8e5f2;border-radius:12px;text-decoration:none';
 const title=document.createElement('span');title.textContent=label;const number=document.createElement('strong');number.style.fontSize='28px';number.textContent=String(value);card.append(title,number);grid.append(card);
 }
 }catch{msg.textContent='تعذر تحميل الإحصائيات. تحقق من الاتصال ثم أعد المحاولة.';}
 const refresh=document.createElement('button');refresh.type='button';refresh.className='alt';refresh.textContent='تحديث الإحصائيات';refresh.style.marginTop='12px';refresh.onclick=()=>loadDashboard(role);panel.append(refresh);
}

function hopeExtendedTools(role){
 document.getElementById('hopeExtended')?.remove();
 if(role!=='admin')return;
 const view=portalView;
 if(!['dashboard','orphans','missing'].includes(view))return;
 const root=view==='dashboard'?q('portalDashboard'):q('sponsorshipCases');
 const panel=document.createElement('div');panel.id='hopeExtended';panel.style.cssText='padding:14px;margin-top:16px;border:1px solid #d8e5f2;border-radius:12px';
 const heading=document.createElement('h3');heading.textContent=view==='dashboard'?'أدوات الإدارة والتقارير':'تصدير ومراسلة';panel.append(heading);
 const status=document.createElement('p');status.setAttribute('role','status');panel.append(status);
 const button=(label,fn)=>{const b=document.createElement('button');b.type='button';b.className='alt';b.textContent=label;b.style.margin='4px';b.onclick=async()=>{b.disabled=true;try{await fn();}catch{status.textContent='تعذر تنفيذ العملية. تحقق من الاتصال والصلاحيات.';}finally{b.disabled=false;}};panel.append(b);return b;};
 const download=(data,name,type)=>{const u=URL.createObjectURL(new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),2000);};
 const all=async(path,filter={})=>{const rows=[];for(let offset=0;;offset+=500){const params=new URLSearchParams({select:'*',order:'id.asc',limit:'500',offset:String(offset),...filter});const batch=await secured(path+'?'+params);if(!Array.isArray(batch))throw Error();rows.push(...batch);if(batch.length<500)return rows;}};
 if(view!=='dashboard'){
 button('تصدير كشف Excel (CSV)',async()=>{if(!confirm('هذا الكشف يحتوي بيانات شخصية. احفظه في مكان آمن. متابعة؟'))return;const rows=await all(casePath,{kind:'eq.'+caseKind});const fields=Object.keys(profileLabels).filter(k=>k!=='kind');const quote=v=>{let a=String(v??'');if(/^[=+@\-\t\r]/.test(a))a="'"+a;return '"'+a.replace(/"/g,'""')+'"';};const header=fields.map(k=>profileLabels[k]).concat('الحالة','الصورة مرفقة');const lines=[header,...rows.map(r=>fields.map(k=>k==='identity'?r.identity:r.data?.[k]).concat(caseStates[r.status]||r.status,r.photo_path?'نعم':'لا'))].map(row=>row.map(quote).join(',')).join('\r\n');download('\uFEFF'+lines,'hope-cases-'+view+'.csv','text/csv;charset=utf-8');status.textContent='تم تجهيز الكشف. الصور ليست مضمّنة في CSV.';});
 button('مراسلة ولي الأمر عبر واتساب',()=>{if(!activeRecord){status.textContent='افتح ملف المستفيد أولاً.';return;}const raw=normalizeDigits(String(activeRecord.data?.phone||'')).replace(/[\s()+-]/g,'');if(!/^[1-9][0-9]{8,14}$/.test(raw)){status.textContent='يلزم رقم هاتف دولي صحيح في الملف.';return;}window.open('https://wa.me/'+raw+'?text='+encodeURIComponent('السلام عليكم، معكم إدارة نبني الأمل. نرجو التواصل معنا بخصوص طلبكم.'),'_blank','noopener,noreferrer');});
 }else{
 button('تنزيل تقرير إحصائي إداري',async()=>{const tables=['camps','attendance','diaries','payroll','deliveries'];const out={version:'V22-preparation',generated_at:new Date().toISOString(),counts:{}};for(const key of tables){const rows=await all('/rest/v1/hope_'+key+'_v14',{select:'id'});out.counts[key]=rows.length;}const cases=await all(casePath,{select:'kind,status'});out.counts.cases=cases.length;out.counts.by_kind={};out.counts.by_status={};for(const c of cases){out.counts.by_kind[c.kind]=(out.counts.by_kind[c.kind]||0)+1;out.counts.by_status[c.status]=(out.counts.by_status[c.status]||0)+1;}download(JSON.stringify(out,null,2),'hope-management-summary.json','application/json');status.textContent='تم تجهيز تقرير إحصائي دون بيانات شخصية. ليس نسخة احتياطية كاملة.';});
 }
 root.append(panel);
}
