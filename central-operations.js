(()=>{const root=document.getElementById('centralOperations');if(!root)return;const el=(tag,txt)=>{const n=document.createElement(tag);if(txt!=null)n.textContent=txt;return n};const schemas={camps:{title:'المخيمات',fields:[['name','اسم المخيم'],['area','المنطقة'],['contact_phone','هاتف المسؤول','tel'],['household_count','عدد الأسر','number']]},attendance:{title:'الحضور والغياب',fields:[['staff_id','الموظف','staff'],['work_date','التاريخ','date'],['status','الحالة',['present','absent','leave']],['notes','ملاحظات']]},diaries:{title:'اليوميات',fields:[['staff_id','الموظف','staff'],['work_date','التاريخ','date'],['summary','تفاصيل العمل','textarea']]},payroll:{title:'الرواتب والسلف',fields:[['staff_id','الموظف','staff'],['period','الشهر (أول يوم)','date'],['amount','الراتب','number'],['advance','السلفة','number'],['currency','العملة',['ILS','USD','JOD','EUR']]]},deliveries:{title:'تسليم المساعدات',fields:[['camp_id','المخيم','camp'],['delivered_on','تاريخ التسليم','date'],['project','المشروع'],['quantity','الكمية','number'],['notes','ملاحظات']]}};const labels={present:'حاضر',absent:'غائب',leave:'إجازة'};const selectedView=new URLSearchParams(location.search).get('view')||'dashboard';let staff=[],camps=[],rows=[],key='camps',editing=null,generation=0;const status=el('p');status.setAttribute('role','status');const nav=el('div');nav.className='buttons';const form=el('form'),table=el('table'),wrap=el('div');wrap.style.overflowX='auto';wrap.append(table);const title=el('h2','الإدارة المركزية | HOPE PRO');const metrics=el('p');const tools=el('div');tools.className='buttons';const csv=el('button','تصدير CSV إلى Excel'),print=el('button','طباعة / PDF');csv.type=print.type='button';csv.textContent='تصدير النتائج المعروضة CSV';print.textContent='طباعة النتائج المعروضة / PDF';tools.append(csv,print);const search=el('input');search.type='search';search.placeholder='بحث في السجلات المعروضة';search.setAttribute('aria-label','بحث في السجلات');const summary=el('p');root.append(title,metrics,status,form,tools,search,summary,wrap);search.oninput=()=>draw();const path=k=>'/rest/v1/hope_'+k+'_v14';const request=(p,o)=>secured(p,o);const fieldText=(k,v)=>k==='staff_id'?(staff.find(x=>x.user_id===v)?.email||v):k==='camp_id'?(camps.find(x=>x.id===v)?.name||v):labels[v]||v||'';for(const [k,s] of Object.entries(schemas)){const btn=el('button',s.title);btn.type='button';btn.onclick=()=>load(k);nav.append(btn)}function fields(){form.replaceChildren();for(const [name,label,type] of schemas[key].fields){const l=el('label',label);let n;if(Array.isArray(type)||type==='staff'||type==='camp'){n=el('select');const opts=Array.isArray(type)?type.map(x=>[x,labels[x]||x]):type==='staff'?staff.map(x=>[x.user_id,x.email||x.user_id]):camps.map(x=>[x.id,x.name]);n.append(new Option('اختر',''));for(const [v,t] of opts)n.append(new Option(t,v))}else{n=el(type==='textarea'?'textarea':'input');if(type!=='textarea')n.type=type||'text';if(type==='number'){n.min='0';n.step=['amount','advance'].includes(name)?'0.01':'1';if(name==='quantity')n.min='1'}if(type==='date')n.value=new Date().toISOString().slice(0,10)}n.name=name;n.required=!['notes','contact_phone','area'].includes(name);if(editing)n.value=editing[name]??'';l.append(n);form.append(l)}const b=el('button',editing?'حفظ التعديل':'إضافة سجل');form.append(b);if(editing){const cancel=el('button','إلغاء التعديل');cancel.type='button';cancel.onclick=()=>{editing=null;fields()};form.append(cancel)}}function draw(){const cols=schemas[key].fields;table.replaceChildren();const head=el('tr');for(const [,l] of cols)head.append(el('th',l));head.append(el('th','إجراء'));table.append(head);const term=search.value.trim().toLocaleLowerCase('ar');const visible=rows.filter(row=>!term||cols.some(([k])=>String(fieldText(k,row[k])).toLocaleLowerCase('ar').includes(term)));summary.textContent='المعروض: '+visible.length+' من '+rows.length;for(const row of visible){const tr=el('tr');for(const [k] of cols)tr.append(el('td',String(fieldText(k,row[k]))));const td=el('td'),b=el('button','تعديل');b.onclick=()=>{editing=row;fields()};td.append(b);tr.append(td);table.append(tr)}}async function load(k){const g=++generation;key=k;editing=null;rows=[];search.value='';summary.textContent='';status.textContent='جاري تحميل السجلات المركزية…';form.replaceChildren();table.replaceChildren();try{const data=[];for(let offset=0;;offset+=500){const batch=await request(path(k)+'?select=*&order=id&limit=500&offset='+offset);if(g!==generation)return;if(!Array.isArray(batch))throw Error();data.push(...batch);if(batch.length<500)break;}if(g!==generation)return;rows=data;fields();draw();status.textContent='عدد السجلات المعروضة: '+rows.length;}catch{if(g===generation)status.textContent='تعذر تحميل البيانات أو الصلاحية غير متاحة.'}}form.onsubmit=async e=>{e.preventDefault();const k=key,id=editing?.id;const body=Object.fromEntries(new FormData(form));for(const [name,,type] of schemas[k].fields)if(type==='number')body[name]=Number(body[name]);const btn=e.submitter;btn.disabled=true;try{await request(path(k)+(id?'?id=eq.'+encodeURIComponent(id):''),{method:id?'PATCH':'POST',body,preferences:'return=representation'});await refreshRefs();await load(k);await counts();status.textContent='تم حفظ السجل مركزياً.'}catch{status.textContent='تعذر الحفظ. تحقق من الحقول وعدم تكرار السجل.'}finally{btn.disabled=false}};function quote(v){let s=String(v??'');if(/^[=+\-@\t\r]/.test(s))s="'"+s;return '"'+s.replace(/"/g,'""')+'"'}csv.onclick=()=>{const cols=schemas[key].fields;const term=search.value.trim().toLocaleLowerCase('ar');const selected=rows.filter(row=>!term||cols.some(([k])=>String(fieldText(k,row[k])).toLocaleLowerCase('ar').includes(term)));const content=[cols.map(x=>quote(x[1])).join(','),...selected.map(row=>cols.map(([k])=>quote(fieldText(k,row[k]))).join(','))].join('\r\n');const u=URL.createObjectURL(new Blob(['\uFEFF',content],{type:'text/csv;charset=utf-8'}));const a=el('a');a.href=u;a.download='hope-'+key+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(u),1000)};print.onclick=()=>{const w=window.open('','_blank');if(!w){status.textContent='اسمح بفتح نافذة الطباعة.';return}w.document.documentElement.dir='rtl';w.document.title=schemas[key].title;const h=w.document.createElement('h1');h.textContent='نبني الأمل | '+schemas[key].title;w.document.body.append(h);const t=table.cloneNode(true);for(const tr of t.rows)tr.lastElementChild?.remove();t.border='1';t.style.borderCollapse='collapse';t.style.width='100%';w.document.body.append(t);w.print()};async function refreshRefs(){
  if (deputyAttendance) {
    staff = await request('/rest/v1/rpc/hope_attendance_staff', {method:'POST', body:{}});
    camps = [];
    return;
  }
const [s,c]=await Promise.all([request('/rest/v1/hope_access_grants?select=email,user_id&user_id=not.is.null'),request(path('camps')+'?select=id,name&order=name')]);staff=s;camps=c;const me=await request('/auth/v1/user');if(me.id&&!staff.some(x=>x.user_id===me.id))staff.push({user_id:me.id,email:me.email||'المدير'})}async function counts(){if(deputyAttendance)return;const result=await Promise.all(Object.keys(schemas).map(async k=>{const data=await request(path(k)+'?select=id&limit=1000');return schemas[k].title+': '+data.length+(data.length===1000?'+':'')}));metrics.textContent=result.join(' | ')}let started=false;
let deputyAttendance=false;
async function activate(role){
  deputyAttendance=role==='deputy'&&selectedView==='attendance';
  if((role!=='admin'&&!deputyAttendance)||!Object.hasOwn(schemas,selectedView)){root.hidden=true;started=false;form.replaceChildren();table.replaceChildren();rows=[];staff=[];camps=[];metrics.textContent='';search.value='';summary.textContent='';generation++;return}root.hidden=false;if(started)return;started=true;try{title.textContent=schemas[selectedView].title;await refreshRefs();await load(selectedView)}catch{status.textContent='تعذر الاتصال بالسجل المركزي.';started=false}}document.addEventListener('hope:portal-role',e=>activate(e.detail));
if (selectedView === 'camps') {
  const panel=el('section'), picker=el('select'), file=el('input'), save=el('button','استيراد الكشف'), note=el('p'), listing=el('table');
  picker.setAttribute('aria-label','المخيم');
  file.type='file';file.accept='.xlsx';file.setAttribute('aria-label','ملف كشف الأسر');
  save.type='button';note.setAttribute('role','status');
  panel.append(el('h3','كشف الأسر'),el('p','اختر المخيم وارفع ملف Excel (.xlsx). الصف الأول: الاسم | رقم الهوية | الجوال. اكتب الهوية والجوال كنوع نص للحفاظ على الصفر في البداية.'),picker,file,save,note,listing);
  root.append(panel);
  let visible=false,busy=false,reader;
  function refreshOptions(){
    const current=picker.value;
    picker.replaceChildren(new Option('اختر مخيماً',''),...camps.map(c=>new Option(c.name,c.id)));
    picker.value=current;
  }
  async function show(){
    listing.replaceChildren();
    const camp=picker.value;
    if(!camp||!visible)return;
    try {
      const data=await request('/rest/v1/hope_camp_households?select=name,identity,phone&order=name,identity&limit=500&camp_id=eq.'+encodeURIComponent(camp));
      if(!visible||picker.value!==camp)return;
      const header=listing.insertRow();
      for(const label of ['الاسم','رقم الهوية','الجوال'])header.append(el('th',label));
      for(const row of data){const tr=listing.insertRow();for(const field of ['name','identity','phone'])tr.append(el('td',row[field]));}
      listing.caption?.remove();
      listing.createCaption().textContent=data.length===500?'أول 500 أسرة مسجلة':'الأسر المسجلة: '+data.length;
    }catch{if(visible&&picker.value===camp)note.textContent='تعذّر تحميل كشف الأسر.';}
  }
  picker.onfocus=refreshOptions;
  picker.onchange=()=>{note.textContent='';void show();};
  function loadReader(){
    if(window.XLSX)return Promise.resolve(window.XLSX);
    return reader??=new Promise((resolve,reject)=>{
      const script=el('script');
      script.src='https://cdn.sheetjs.com/xlsx-0.20.3/package/dist/xlsx.full.min.js';
      script.integrity='sha384-EnyY0/GSHQGSxSgMwaIPzSESbqoOLSexfnSMN2AP+39Ckmn92stwABZynq1JyzdT';
      script.crossOrigin='anonymous';
      script.onload=()=>resolve(window.XLSX);
      script.onerror=()=>{reader=null;script.remove();reject(Error('تعذّر تحميل قارئ Excel.'));};
      document.head.append(script);
    });
  }
  const normalized=value=>String(value??'').trim().replace(/[٠-٩۰-۹]/g,d=>String(d.charCodeAt(0)&15));
  save.onclick=async()=>{
    const camp=picker.value,input=file.files[0];
    if(busy||!visible)return;
    if(!camp||!input||!/\.xlsx$/i.test(input.name)||input.size>2097152){note.textContent='اختر مخيماً وملف Excel بحجم لا يتجاوز 2 ميغابايت.';return;}
    busy=true;picker.disabled=file.disabled=save.disabled=true;
    try {
      const XLSX=await loadReader();
      const book=XLSX.read(await input.arrayBuffer(),{sheetRows:502});
      const sheet=book.Sheets[book.SheetNames[0]];
      const grid=XLSX.utils.sheet_to_json(sheet,{header:1,raw:false,blankrows:true});
      if(grid.length<2||grid.length>501)throw Error('استخدم ملفاً يحتوي على 1 إلى 500 صف بعد العناوين.');
      const headers=grid[0].map(v=>normalized(v).replace(/[أإآ]/g,'ا').replace(/\s+/g,' '));
      const columns=[['الاسم','اسم رب الاسرة','اسم رب الاسره'],['رقم الهوية','الهوية'],['الجوال','رقم الجوال','جوال','رقم الهاتف']].map(aliases=>headers.findIndex(h=>aliases.includes(h)));
      if(columns.includes(-1))throw Error('أضف إلى الصف الأول: الاسم، رقم الهوية، الجوال.');
      const entries=new Map(),invalid=[];
      grid.slice(1).forEach((row,index)=>{
        if(!row.some(value=>normalized(value)))return;
        const [name,identity,phone]=columns.map(i=>normalized(row[i]));
        const mobile=phone.replace(/[\s()-]/g,'');
        if(name.length<2||name.length>160||!/^\d{9}$/.test(identity)||!/^\+?\d{8,15}$/.test(mobile)){invalid.push(index+2);return;}
        if(!entries.has(identity))entries.set(identity,{camp_id:camp,name,identity,phone:mobile});
      });
      if(invalid.length)throw Error('راجع الصفوف: '+invalid.join('، ')+'. لم يُحفظ الكشف.');
      if(!entries.size)throw Error('الكشف فارغ.');
      if(!visible)return;
      const saved=await request('/rest/v1/hope_camp_households?on_conflict=camp_id,identity&select=identity',{method:'POST',preferences:'resolution=ignore-duplicates,return=representation',body:[...entries.values()]});
      if(!visible)return;
      file.value='';
      note.textContent='تم حفظ '+saved.length+' أسرة. الهويات المكررة لا تُستبدل.';
      await show();
    }catch(error){if(visible)note.textContent=error instanceof Error?error.message:'تعذّر استيراد الملف.';}
    finally{busy=false;picker.disabled=file.disabled=save.disabled=false;}
  };
  document.addEventListener('hope:portal-role',event=>{
    visible=event.detail==='admin';panel.hidden=!visible;
    if(!visible){listing.replaceChildren();file.value='';picker.replaceChildren();note.textContent='';}
  });
  panel.hidden=true;
}
})();