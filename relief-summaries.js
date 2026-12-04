'use strict';

async function loadReliefSummaries() {
  const status=document.getElementById('status');
  try {
    const response=await fetch('https://mdayxgtxannasfmfhnva.supabase.co/rest/v1/rpc/hope_relief_public_summaries',{
      headers:{apikey:'sb_publishable_a7zd4PFpYf2-YtJstDOWtg_KKGJdL0t'}
    });
    if(!response.ok) throw Error();
    const rows=await response.json();
    for(const row of rows){
      const card=document.createElement('article');
      const title=document.createElement('h2');
      title.textContent=row.title;
      const meta=document.createElement('p');
      meta.textContent='رقم المشروع '+row.project_number+' · '+row.implemented_on+' · '+row.beneficiaries+' مستفيد';
      const summary=document.createElement('p');
      summary.textContent=row.donor_summary;
      card.append(title,meta,summary);
      document.getElementById('summaries').append(card);
    }
    status.textContent=rows.length?'':'لا توجد ملخصات منشورة حاليًا.';
  } catch {status.textContent='تعذّر تحميل الملخصات الآن.';}
}

loadReliefSummaries();
