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
  const barWidth=Math.min(28,(right-left)/(timeline.length+1)*.56);
  const gradient=ctx.createLinearGradient(0,top,0,bottom);
  gradient.addColorStop(0,'#2677e6');
  gradient.addColorStop(1,'#88c9ff');
  ctx.fillStyle=gradient;
  timeline.forEach((day,index)=>{
    if(day.views)ctx.fillRect(x(index)-barWidth/2,y(day.views),barWidth,bottom-y(day.views));
  });
  ctx.beginPath();
  timeline.forEach((day,index)=>index?ctx.lineTo(x(index),y(day.views)):ctx.moveTo(x(index),y(day.views)));
  ctx.strokeStyle='#123d79';ctx.lineWidth=1.75;ctx.stroke();
  ctx.fillStyle='#123d79';
  for(const [index,day] of timeline.entries()){
    if(!day.views)continue;
    ctx.beginPath();ctx.arc(x(index),y(day.views),2.5,0,Math.PI*2);ctx.fill();
  }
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
      const groups=[
        ['الأيتام',Number(summary.orphans),'orphans'],
        ['أبناء المفقودين',Number(summary.missing),'missing']
      ];
      const caseTotal=groups.reduce((total,[,count])=>total+count,0);
      q('impactCaseTotal').textContent=impactNumbers.format(caseTotal);
      q('impactRing').style.setProperty('--orphan-share',(caseTotal?groups[0][1]/caseTotal*100:0)+'%');
      q('impactRing').classList.toggle('is-empty',caseTotal===0);
      q('impactCaseLegend').replaceChildren(...groups.map(([label,count,view])=>{
        const row=document.createElement('div'),term=document.createElement('dt'),value=document.createElement('dd');
        const link=document.createElement('a');
        link.href='/login.html?view='+view;
        link.textContent=label;
        term.append(link);
        value.textContent=impactNumbers.format(count);
        row.append(term,value);
        return row;
      }));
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
  refreshOnlineVisitors();
  openFacebookMetrics(root);
  refresh();
}


let facebookMetricsRun=0;
function openFacebookMetrics(root){
  const cards=q('impactFacebookCards');
  const status=q('impactFacebookStatus');
  const period=q('impactFacebookPeriod');
  if(!cards||!status||!period)return;

  function draw(data){
    const list=[
      ['متابعو الصفحة',data?.followers,'إجمالي المتابعين'],
      ['مشاهدات محتوى فيسبوك',data?.views,'آخر '+period.value+' يومًا'],
      ['التفاعلات',data?.reactions,data?.posts?'على آخر '+data.posts+' منشورًا':'على المنشورات الأخيرة'],
      ['التعليقات',data?.comments,data?.posts?'على آخر '+data.posts+' منشورًا':'على المنشورات الأخيرة']
    ];
    cards.replaceChildren(...list.map(([label,value,note])=>{
      const card=document.createElement('article');
      card.className='impact-social-kpi';
      const title=document.createElement('span');title.textContent=label;
      const number=document.createElement('strong');number.textContent=Number.isSafeInteger(value)?impactNumbers.format(value):'—';
      const caption=document.createElement('small');caption.textContent=note;
      card.append(title,number,caption);
      return card;
    }));
  }

  async function refresh(){
    const run=++facebookMetricsRun;
    draw(null);
    status.textContent='جارٍ تحميل إحصائيات فيسبوك…';
    try{
      const endpoint='https://nabni-alamal-facebook-sync.amjadabushaban01.workers.dev/stats?days='+period.value;
      const response=await fetch(endpoint,{headers:{Authorization:'Bearer '+session.access_token},signal:AbortSignal.timeout(18000)});
      if(!response.ok)throw Error('Facebook metrics unavailable');
      const data=await response.json();
      if(run!==facebookMetricsRun||!session||root.hidden)return;
      draw(data);
      const missing=[data.followers,data.views,data.reactions,data.comments].some(value=>!Number.isSafeInteger(value));
      status.textContent=missing?'بعض الأرقام غير متاحة من اتصال Meta الحالي.':'المصدر: Meta';
    }catch{
      if(run===facebookMetricsRun&&!root.hidden)status.textContent='تعذّر جلب إحصائيات فيسبوك حاليًا.';
    }
  }
  period.onchange=refresh;
  refresh();
}

let onlineVisitorsPending = false;

async function refreshOnlineVisitors() {
  if (onlineVisitorsPending || !session || q('impactDashboard').hidden ||
      document.visibilityState !== 'visible') return;

  const status = q('impactOnlineStatus');
  const count = q('impactOnlineCount');
  const currentUser = session.user?.id;
  onlineVisitorsPending = true;
  try {
    const result = await secured('/rest/v1/rpc/hope_online_visitor_count', {method:'POST', body:{}});
    if (!session || session.user?.id !== currentUser || q('impactDashboard').hidden) return;
    if (!Number.isSafeInteger(result) || result < 0) throw Error();
    count.textContent = impactNumbers.format(result);
    status.textContent = '';
  } catch {
    count.textContent = '—';
    status.textContent = 'تعذّر تحديث عدد المتصلين.';
  } finally {
    onlineVisitorsPending = false;
  }
}

document.addEventListener('visibilitychange', refreshOnlineVisitors);
setInterval(refreshOnlineVisitors, 30000);
