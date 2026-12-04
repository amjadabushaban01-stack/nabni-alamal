'use strict';

function openReliefReports() {
  const path='/rest/v1/hope_relief_projects';
  const storage='/storage/v1/object';
  const bucket='hope-relief-attachments';
  const form=q('reliefProjectForm');
  const uploads=q('reliefAttachmentForm');
  const month=q('reliefMonth');
  let active;
  let listRequest=0;
  const today=new Intl.DateTimeFormat('en-CA',{year:'numeric',month:'2-digit',day:'2-digit',timeZone:'Asia/Gaza'});
  month.value=today.format(new Date()).slice(0,7);
  const number=new Intl.NumberFormat('ar-PS');
  const money=(amount,currency)=>new Intl.NumberFormat('ar-PS',{style:'currency',currency}).format(amount/100);
  const textFields=['project_number','title','category','implemented_on','place','currency','operations_report','finance_report','donor_summary'];
  const types={pdf:'application/pdf',jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp',
    docx:'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    xlsx:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'};
  const element=(tag,text)=>{
    const node=document.createElement(tag);
    node.textContent=text;
    return node;
  };

  async function loadMonth() {
    const revision=++listRequest;
    const value=month.value;
    if(!/^\d{4}-\d{2}$/.test(value)) return;
    q('reliefStatus').textContent='جارٍ تحميل سجل الشهر…';
    try {
      const [year,part]=value.split('-').map(Number);
      const next=new Date(Date.UTC(year,part,1)).toISOString().slice(0,10);
      const rows=[];
      for(let offset=0;;offset+=300){
        const query=new URLSearchParams({select:'id,project_number,title,category,implemented_on,beneficiaries,households,household_codes,currency,funding,expenses,summary_approved',
          implemented_on:'gte.'+value+'-01',and:'(implemented_on.lt.'+next+')',order:'implemented_on.desc,id.desc',offset:String(offset),limit:'300'});
        const page=await secured(path+'?'+query);
        if(revision!==listRequest || q('reliefReports').hidden) return;
        rows.push(...page);
        if(page.length<300) break;
      }
      let beneficiaries=0, households=0, allCoded=true;
      const codes=new Set();
      const totals=new Map();
      const cards=[];
      for(const row of rows){
        beneficiaries+=row.beneficiaries;
        households+=row.households;
        if(row.households!==new Set(row.household_codes).size) allCoded=false;
        for(const code of row.household_codes) codes.add(code);
        const total=totals.get(row.currency)||{funding:0,expenses:0};
        const funding=Math.round(Number(row.funding)*100);
        const expenses=Math.round(Number(row.expenses)*100);
        total.funding+=funding;
        total.expenses+=expenses;
        totals.set(row.currency,total);
        const card=element('li','');
        card.append(element('strong',row.project_number+' · '+row.title),
          element('p',row.implemented_on+' · '+number.format(row.beneficiaries)+' مستفيد · '+number.format(row.households)+' أسرة'),
          element('p','التمويل '+money(funding,row.currency)+' · المصروفات '+money(expenses,row.currency)+' · الرصيد '+money(funding-expenses,row.currency)));
        if(row.summary_approved) card.append(element('p','ملخص منشور'));
        const open=element('button','فتح ملف المشروع');
        open.type='button';
        open.className='alt';
        open.onclick=async()=>{
          open.disabled=true;
          try {
            const [record]=await secured(path+'?id=eq.'+row.id+'&select=*');
            if(!record) throw Error();
            if(!q('reliefReports').hidden) show(record);
          } catch {q('reliefStatus').textContent='تعذّر فتح ملف المشروع.';}
          finally {open.disabled=false;}
        };
        card.append(open);
        cards.push(card);
      }
      const unique=allCoded&&households>0 ? ' · الأسر الفريدة '+number.format(codes.size) :
        households>0 ? ' · حساب الأسر الفريدة يحتاج رموزًا لكل الأسر المسجلة' : '';
      q('reliefTotals').textContent=rows.length ?
        number.format(rows.length)+' مشروع · '+number.format(beneficiaries)+' استفادة فردية · '+number.format(households)+' استفادة أسرية'+unique :
        'لا توجد مشاريع مسجلة لهذا الشهر.';
      q('reliefFinancialTotals').replaceChildren(...[...totals].flatMap(([currency,total])=>[
        element('dt',currency),element('dd','التمويل '+money(total.funding,currency)+' · المصروفات '+money(total.expenses,currency)+' · الرصيد '+money(total.funding-total.expenses,currency))
      ]));
      q('reliefProjectList').replaceChildren(...cards);
      q('reliefStatus').textContent='';
    } catch {
      if(revision===listRequest) q('reliefStatus').textContent='تعذّر تحميل سجل الشهر. اختر الشهر مرة أخرى.';
    }
  }

  function show(record) {
    active=record;
    form.reset();
    uploads.reset();
    q('reliefFormStatus').textContent='';
    q('reliefAttachmentStatus').textContent='';
    q('reliefFiles').replaceChildren();
    q('reliefFormHeading').textContent=record?'ملف المشروع · '+record.title:'إضافة مشروع إغاثي';
    form.elements.implemented_on.value=today.format(new Date());
    if(record){
      for(const field of [...textFields,'beneficiaries','households','funding','expenses']) form.elements[field].value=record[field];
      form.elements.household_codes.value=record.household_codes.join('\n');
      form.elements.summary_approved.checked=record.summary_approved;
    }
    form.hidden=false;
    uploads.hidden=!record;
    form.scrollIntoView({block:'start'});
    form.elements.project_number.focus({preventScroll:true});
    if(record) loadFiles(record.id);
  }

  async function loadFiles(id) {
    try {
      const groups=await Promise.all(['administrative','financial'].map(async folder=>{
        const items=[];
        for(let offset=0;;offset+=100){
          const files=await secured(storage+'/list/'+bucket,{method:'POST',body:{prefix:id+'/'+folder,limit:100,offset,sortBy:{column:'name',order:'asc'}}});
          items.push(...files.map(file=>({folder,name:file.name})));
          if(files.length<100) return items;
        }
      }));
      if(active?.id!==id || q('reliefReports').hidden) return;
      const items=groups.flat().map(({folder,name})=>{
        const row=element('li',folder==='financial'?'مالي · ':'إداري · ');
        const button=element('button',name.slice(37));
        button.type='button';
        button.className='alt';
        button.onclick=async()=>{
          button.disabled=true;
          try {
            const signed=await secured(storage+'/sign/'+bucket+'/'+id+'/'+folder+'/'+encodeURIComponent(name),
              {method:'POST',body:{expiresIn:60}});
            if(!signed?.signedURL?.startsWith('/object/sign/'+bucket+'/')) throw Error();
            const link=document.createElement('a');
            link.href=supabaseUrl+'/storage/v1'+signed.signedURL;
            link.target='_blank';
            link.rel='noopener noreferrer';
            link.click();
          } catch {q('reliefAttachmentStatus').textContent='تعذّر فتح المرفق.';}
          finally {button.disabled=false;}
        };
        row.append(button);
        return row;
      });
      q('reliefFiles').replaceChildren(...(items.length?items:[element('li','لا توجد مرفقات بعد.')]));
    } catch {
      if(active?.id===id) q('reliefAttachmentStatus').textContent='تعذّر تحميل قائمة المرفقات.';
    }
  }

  form.onsubmit=async event=>{
    event.preventDefault();
    const records=new FormData(form);
    const body=Object.fromEntries(textFields.map(field=>[field,String(records.get(field)).trim()]));
    const status=q('reliefFormStatus');
    for(const field of ['beneficiaries','households','funding','expenses']) body[field]=Number(records.get(field));
    body.household_codes=[...new Set(String(records.get('household_codes')).split(/\r?\n/).map(code=>code.trim().toLowerCase()).filter(Boolean))];
    body.summary_approved=records.has('summary_approved');
    if(!body.project_number||!body.title){status.textContent='اكتب اسم المشروع ورقمه.';return;}
    if(body.summary_approved&&!body.donor_summary){status.textContent='اكتب ملخص المتبرعين قبل اعتماده.';return;}
    if(body.household_codes.length&&(body.household_codes.length!==body.households || body.household_codes.some(code=>code.length>48))){
      status.textContent='أدخل رمزًا داخليًا مختلفًا لكل أسرة، بطول أقصاه 48 حرفًا.';
      return;
    }
    const current=active;
    body.version=crypto.randomUUID();
    const button=event.submitter;
    button.disabled=true;
    q('reliefNew').disabled=true;
    q('reliefCancel').disabled=true;
    try {
      const target=current?path+'?id=eq.'+current.id+'&version=eq.'+current.version:path;
      const [saved]=await secured(target,{method:current?'PATCH':'POST',body,preferences:'return=representation'});
      if(!saved){status.textContent='عدّل مسؤول آخر الملف. افتحه من سجل الشهر قبل إعادة الحفظ.';return;}
      if(q('reliefReports').hidden) return;
      month.value=saved.implemented_on.slice(0,7);
      show(saved);
      status.textContent='تم حفظ تقرير المشروع.';
      await loadMonth();
    } catch(error){status.textContent=error.code==='23505'?'رقم المشروع مستخدم بالفعل.':'تعذّر حفظ التقرير.';}
    finally {button.disabled=false;q('reliefNew').disabled=false;q('reliefCancel').disabled=false;}
  };

  uploads.onsubmit=async event=>{
    event.preventDefault();
    if(!active) return;
    const data=new FormData(uploads);
    const file=data.get('file');
    const ext=file.name.split('.').at(-1).toLowerCase();
    const status=q('reliefAttachmentStatus');
    if(!types[ext] || !file.size || file.size>10485760){
      status.textContent='اختر ملف PDF أو صورة أو ملف Word أو Excel حتى 10 ميغابايت.';return;
    }
    const folder=data.get('folder');
    const id=active.id;
    const label=file.name.slice(0,-ext.length-1).replace(/[^a-zA-Z0-9_-]+/g,'-').replace(/^-+|-+$/g,'').slice(0,70)||'attachment';
    const name=crypto.randomUUID()+'-'+label+'.'+ext;
    event.submitter.disabled=true;
    try {
      await secured(storage+'/'+bucket+'/'+id+'/'+folder+'/'+name,{method:'POST',body:file.slice(0,file.size,types[ext])});
      if(active?.id!==id) return;
      uploads.elements.file.value='';
      status.textContent='تم حفظ المرفق.';
      await loadFiles(id);
    } catch {if(active?.id===id) status.textContent='تعذّر رفع المرفق.';}
    finally {event.submitter.disabled=false;}
  };
  q('reliefNew').onclick=()=>show(null);
  q('reliefCancel').onclick=()=>{active=null;form.reset();uploads.reset();form.hidden=true;uploads.hidden=true;q('reliefFiles').replaceChildren();q('reliefNew').focus();};
  month.onchange=loadMonth;
  return loadMonth();
}
