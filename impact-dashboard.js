'use strict';

let impactRequest = 0;
let impactResize;
const impactNumbers = new Intl.NumberFormat('ar-PS');
const impactDates = new Intl.DateTimeFormat('ar-PS', {day:'numeric',month:'short',timeZone:'UTC'});

function drawImpactChart(timeline) {
  const canvas=q('impactChart');
  const ctx=canvas.getContext('2d');
  const width=canvas.clientWidth, height=canvas.clientHeight;
  if(!ctx||!width||!height||!timeline.length) return;
  const ratio=window.devicePixelRatio||1;
  canvas.width=width*ratio;
  canvas.height=height*ratio;
  ctx.setTransform(ratio,0,0,ratio,0,0);
  ctx.font='11px system-ui';
  const max=Math.max(4,Math.ceil(Math.max(...timeline.map(day=>day.views))/4)*4);
  const left=38, right=width-12, top=10, bottom=height-26;
  const x=index=>left+index*(right-left)/Math.max(1,timeline.length-1);
  const y=value=>bottom-value*(bottom-top)/max;
  ctx.textAlign='right';
  for(let step=0;step<=4;step++){
    const value=max*step/4;
    ctx.strokeStyle='#dbe7f5';
    ctx.beginPath();ctx.moveTo(left,y(value));ctx.lineTo(right,y(value));ctx.stroke();
    ctx.fillStyle='#44627e';ctx.fillText(impactNumbers.format(value),left-5,y(value)+3);
  }
  ctx.beginPath();
  timeline.forEach((day,index)=>index?ctx.lineTo(x(index),y(day.views)):ctx.moveTo(x(index),y(day.views)));
  ctx.strokeStyle='#1d63bf';ctx.lineWidth=2.5;ctx.stroke();
  ctx.lineTo(x(timeline.length-1),bottom);ctx.lineTo(left,bottom);ctx.closePath();
  ctx.fillStyle='#1d63bf25';ctx.fill();
  const marks=new Set([0,Math.round((timeline.length-1)/2),timeline.length-1]);
  for(const index of marks){
    ctx.textAlign=index===0?'left':index===timeline.length-1?'right':'center';
    ctx.fillStyle='#44627e';
    ctx.fillText(impactDates.format(new Date(timeline[index].day+'T00:00:00Z')),x(index),height-6);
  }
}

function openImpactDashboard(){
  const root=q('impactDashboard');
  const period=q('impactPeriod');
  const status=q('impactStatus');
  document.body.classList.add('hope-impact-overview');
  q('portalDashboardIntro').hidden=true;
  root.hidden=false;
  async function refresh(){
    const run=++impactRequest;
    status.textContent='جارٍ تحميل الإحصائيات…';
    try{
      const summary=await secured('/rest/v1/rpc/hope_impact_dashboard',{
        method:'POST',body:{days:Number(period.value)}
      });
      if(run!==impactRequest||!session||root.hidden) return;
      const metrics=[
        ['المشاهدات',summary.views,'خلال الفترة المحددة'],
        ['ردود الإدارة',summary.responses,'إحالة أو رفض طلب','beneficiary-review'],
        ['الأسر النازحة',summary.households,'إجمالي المسجّلة بالمخيمات','camps'],
        ['الأيتام',summary.orphans,'إجمالي الحالات المسجّلة','orphans'],
        ['أبناء المفقودين',summary.missing,'إجمالي الحالات المسجّلة','missing']
      ];
      const cards=metrics.map(([label,value,caption,view])=>{
        const card=document.createElement(view?'a':'article');
        if(view)card.href='/login.html?view='+view;
        card.className='impact-kpi';
        const title=document.createElement('span');title.textContent=label;
        const number=document.createElement('strong');number.textContent=impactNumbers.format(value);
        const note=document.createElement('small');note.textContent=caption;
        card.append(title,number,note);
        return card;
      });
      q('impactCards').replaceChildren(...cards);
      const requestRows=[['تم الرد خلال الفترة',summary.responses],['بانتظار المراجعة الآن',summary.pending]].map(([label,value])=>{
        const row=document.createElement('div'),term=document.createElement('dt'),count=document.createElement('dd');
        term.textContent=label;count.textContent=impactNumbers.format(value);row.append(term,count);return row;
      });
      q('impactRequests').replaceChildren(...requestRows);
      const timeline=summary.timeline;
      q('impactTimeline').replaceChildren(...timeline.map(day=>{
        const row=document.createElement('tr');
        for(const value of [impactDates.format(new Date(day.day+'T00:00:00Z')),impactNumbers.format(day.views),impactNumbers.format(day.responses)]){
          const cell=document.createElement('td');cell.textContent=value;row.append(cell);
        }
        return row;
      }));
      impactResize?.disconnect();
      impactResize=new ResizeObserver(()=>drawImpactChart(timeline));
      impactResize.observe(q('impactChart'));
      drawImpactChart(timeline);
      status.textContent='';
    }catch{
      if(run===impactRequest&&!root.hidden)status.textContent='تعذّر تحميل الإحصائيات. غيّر الفترة أو حدّث الصفحة للمحاولة.';
    }
  }
  period.onchange=refresh;
  refresh();
}
