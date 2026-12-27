// CFA chapter-level study and spaced revision planner.
// Uses the Firebase connection already established by the main Hub module.
export function initCfaPlanner(deps) {
  const { $, fs, doc, collection, onSnapshot, addDoc, updateDoc, deleteDoc, setDoc, state, topics } = deps;
  const WEIGHTS = { ethics:12.5, quant:12.5, econ:7.5, fsa:12.5, corp:7.5, equity:12.5, fi:12.5, deriv:7.5, alts:7.5, pm:10 };
  const DIFFICULTY = { ethics:3, quant:4, econ:3, fsa:5, corp:2, equity:4, fi:5, deriv:4, alts:2, pm:3 };
  const ORDER = topics.map(t => t[0]);
  const REVIEW_DAYS = [3, 7, 14, 30];
  const today = () => {
    const d = new Date(), p = n => String(n).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth()+1) + "-" + p(d.getDate());
  };
  const plus = (ds, n) => {
    const d = new Date(ds + "T12:00:00");
    d.setDate(d.getDate() + n);
    const p = m => String(m).padStart(2, "0");
    return d.getFullYear() + "-" + p(d.getMonth()+1) + "-" + p(d.getDate());
  };
  const diff = (a, b) => {
    const utc = x => { const v = x.split("-").map(Number); return Date.UTC(v[0],v[1]-1,v[2]); };
    return Math.round((utc(b) - utc(a)) / 86400000);
  };
  const nice = ds => new Date(ds + "T12:00:00").toLocaleDateString("en-IN", {day:"numeric", month:"short", year:"numeric"});
  const subName = k => (topics.find(t => t[0] === k) || [k,k])[1];
  const make = (tag, cls, txt) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (txt !== undefined) e.textContent = txt;
    return e;
  };
  const planDoc = () => doc(fs,"users",state().uid,"meta","cfa");
  const chDoc = id => doc(fs,"users",state().uid,"cfaRevisionChapters",id);
  let owner = null, chapters = [], viewDate = today(), savedMsg = "", loading = true;
  let initialized = false;
  function initUI() {
    if (initialized) return;
    initialized = true;
    const subject = $("cpSubject"), filter = $("cpFilter");
    for (const [k,name] of topics) {
      for (const sel of [subject,filter]) {
        const o = make("option", "", name);
        o.value = k;
        sel.appendChild(o);
      }
    }
    filter.insertBefore(Object.assign(make("option","","All subjects"), {value:"all"}),filter.firstChild);
    filter.value = "all";
    $("cpDate").value = today();
    $("cpViewDate").value = today();
    $("cpMocks").value = "12";
    $("cpSubject").value = "fi";
    $("cpViewPrev").onclick = () => { viewDate = plus(viewDate,-1); render(); };
    $("cpViewNext").onclick = () => { viewDate = plus(viewDate,1); render(); };
    $("cpViewDate").onchange = e => { if(e.target.value) viewDate=e.target.value; render(); };
    $("cpSubject").onchange = showSuggestions;
    $("cpChapterName").addEventListener("input", renderChapterEstimate);
    $("cpPlanOnly").onchange = () => { $("cpDateRow").hidden = $("cpPlanOnly").checked; };
    $("cpFilter").onchange = renderChapters;
    $("cpSave").onclick = savePlan;
    $("cpChapterForm").onsubmit = addChapter;
    showSuggestions();
  }
  function start(userId) {
    initUI();
    owner = userId;
    chapters = [];
    loading = true;
    savedMsg = "";
    viewDate = today();
    $("cpViewDate").value = viewDate;
    $("cpDate").value = today();
    render();
    return onSnapshot(collection(fs,"users",userId,"cfaRevisionChapters"), snap => {
      if (owner !== userId) return;
      chapters = snap.docs.map(d => ({id:d.id, ...d.data()}));
      loading = false;
      render();
    }, err => {
      if (owner === userId) {
        loading = false;
        $("cpMsg").textContent = "Chapter history could not be loaded. Check Firebase permissions.";
        console.error(err);
      }
    });
  }
  function configuration() {
    const cfa = state().cfa || {};
    const start = cfa.plannerStart || today();
    const exam = cfa.examDate || "2027-02-24";
    const span = Math.max(0,diff(start,exam));
    const mocks = Math.min(span,Math.max(10,Math.min(15, Number(cfa.plannerMocks)||12)));
    return {start,exam,mocks,studyDays:Math.max(0,span-mocks)};
  }
  function chapterProgress(k) {
    const b = (state().books || []).filter(x => x.topic===k);
    let completed=0,total=0;
    for (const book of b) for(const [i,section] of (book.structure || []).entries()) {
      for(const [j] of (section.chapters||[]).entries()){
        total++;
        if((book.done||{})[i+"_"+j]) completed++;
      }
    }
    const p = (state().cfa?.progress||{})[k];
    if(!total && p?.total) return Math.max(0,Math.min(1,p.done/p.total));
    return total ? completed/total : 0;
  }
  function allocate() {
    const cfg=configuration(), cfa=state().cfa || {};
    const entries=ORDER.map(k => {
      const d=Math.max(1,Math.min(5,Number(cfa.plannerDifficulties?.[k]) || DIFFICULTY[k]));
      const progress=chapterProgress(k);
      const score=WEIGHTS[k]*(0.6+0.25*d)*(1-0.55*progress);
      return {key:k,name:subName(k),difficulty:d,progress,weight:WEIGHTS[k],score,days:0};
    });
    if (cfg.studyDays) {
      const remaining=cfg.studyDays>=entries.length?cfg.studyDays-entries.length:cfg.studyDays;
      if (cfg.studyDays>=entries.length) entries.forEach(e=>e.days=1);
      const weightSum=entries.reduce((sum,e)=>sum+e.score,0);
      const ranks=entries.map((e,i)=>{
        const exact=remaining*e.score/weightSum;
        const n=Math.floor(exact);
        e.days+=n;
        return {i,frac:exact-n};
      }).sort((a,b)=>b.frac-a.fr);
      let leftover=cfg.studyDays-entries.reduce((sum,e)=>sum+e.days,0);
      for(const item of ranks) { if(leftover<=0) break; entries[item.i].days++; leftover--; }
    }
    return {cfg,entries,mockStart:plus(cfg.start,cfg.studyDays)};
  }
  // Linked-book chapters plus any chapters entered directly by the learner.
  // Unlisted chapter counts are estimated until the user adds their chapter list.
  function inventory(topic) {
    const keys=new Set(),completed=new Set();
    for(const book of (state().books||[]).filter(b=>b.topic===topic)){
      (book.structure||[]).forEach((section,i)=>(section.chapters||[]).forEach((ch,j)=>{
        const title=(ch.title||"").trim().toLowerCase();if(!title)return;
        keys.add(title);
        if(book.done?.[i+"_"+j]) completed.add(title);
      }));
    }
    for(const ch of chapters.filter(x=>x.topic===topic)){
      const title=(ch.title||"").trim().toLowerCase();if(!title)continue;
      keys.add(title);
      if(ch.studiedOn)completed.add(title);
    }
    const configured=Number(state().cfa?.progress?.[topic]?.total)||0;
    const provisional=keys.size===0 && configured===0;
    return {total:provisional?8:Math.max(1,keys.size,configured),known:keys.size,done:completed.size,provisional};
  }
  function perChapter(topic,plan) {
    const entry=plan.entries.find(x=>x.key===topic);
    if(!entry)return 0;
    const {total,done}=inventory(topic);
    return Math.max(.25,Math.round(entry.days/Math.max(1,total-done)*4)/4);
  }
  function renderChapterEstimate() {
    const topic=$("cpSubject").value;
    if(!topic)return;
    const plan=allocate(),entry=plan.entries.find(x=>x.key===topic),info=inventory(topic);
    if(!entry)return;
    $("cpEstimate").textContent="Suggested ~"+perChapter(topic,plan)+" study day(s) per chapter. "+
      entry.days+" days budgeted for "+subName(topic)+
      (info.known?" across "+info.known+" known chapters.":" (provisional estimate: 8 chapters).");
  }
  async function savePlan() {
    const st=$("cpStart").value, mocks=Number($("cpMocks").value);
    if (!st || !Number.isInteger(mocks) || mocks<10 || mocks>15) return;
    $("cpSave").disabled=true;
    $("cpSettingsStatus").textContent="Saving plan…";
    try {
      await setDoc(planDoc(),{plannerStart:st,plannerMocks:mocks},{merge:true});
      $("cpSettingsStatus").textContent="Saved to your account.";
    } catch(e) {
      $("cpSettingsStatus").textContent="Could not save plan settings.";
      console.error(e);
    } finally { $("cpSave").disabled=false; }
  }
  function showSuggestions() {
    const choices = new Set();
    const topic=$("cpSubject").value;
    for(const b of (state().books||[]).filter(x=>x.topic===topic)){
      for(const section of (b.structure||[])) for(const ch of (section.chapters||[])){
        if(ch.title) choices.add(ch.title);
      }
    }
    const list=$("cpSuggestions"); list.replaceChildren();
    for(const name of choices) {
      const o=make("option");
      o.value=name;
      list.appendChild(o);
    }
    $("cpSuggestionsNote").textContent=choices.size ? choices.size+" chapters available from your books. You can also type any chapter name." : "Type a chapter name, or add a book in the Books tab for suggestions.";
    renderChapterEstimate();
  }
  async function addChapter(e) {
    e.preventDefault();
    const st=state(), title=$("cpChapterName").value.trim(), topic=$("cpSubject").value;
    const planOnly=$("cpPlanOnly").checked, studiedOn=planOnly?null:$("cpDate").value;
    const existing=chapters.some(ch=>ch.topic===topic && (ch.title||"").trim().toLowerCase()===title.toLowerCase());
    if (!title || (!planOnly && !studiedOn)) return;
    if (existing) { $("cpMsg").textContent="This chapter is already logged. Use its scheduled revisions below."; return; }
    if(studiedOn && studiedOn>today()) { $("cpMsg").textContent="You can log a chapter after studying it, not for a future day."; return; }
    const btn=$("cpAdd"); btn.disabled=true; $("cpMsg").textContent="Saving chapter…";
    try {
      await addDoc(collection(fs,"users",st.uid,"cfaRevisionChapters"), {
        topic,title,studiedOn,notes:$("cpChapterNote").value.trim(),reviews:{},retries:{},createdAt:Date.now()
      });
      $("cpChapterName").value=""; $("cpChapterNote").value="";
      $("cpMsg").textContent=planOnly?"Chapter added. Study it whenever you choose, then mark it finished.":"Chapter saved. Reviews set for days 3, 7, 14 and 30.";
    } catch(err) {
      $("cpMsg").textContent="Couldn't save the chapter. Try again.";
      console.error(err);
    } finally {btn.disabled=false;}
  }
  function plannedTask(day, plan) {
    const {cfg,mockStart}=plan;
    if(day<cfg.start)return "Plan starts "+nice(cfg.start)+".";
    if(day>=cfg.exam)return day===cfg.exam?"Exam day — no new study.":"The exam date has passed.";
    if(day>=mockStart){
      const i=diff(mockStart,day);
      return i%3===0?"Suggested: full mock and review of weak areas":
        i%3===1?"Suggested: review mock mistakes and weak chapters":"Suggested: timed practice and formula recall";
    }
    return "Study whichever chapter you prefer. The planner sets your revisions after you finish it.";
  }
  async function markReview(ch,stage,rating,onDate) {
    const button=$("cpDue").querySelector('[data-review="'+ch.id+':'+stage+'"]');
    if(button)button.disabled=true;
    try{
      const data={};
      data["reviews.d"+stage]={doneOn:onDate,rating};
      data["retries.d"+stage]=rating==="hard"?{dueOn:plus(onDate,1),doneOn:null}:null;
      await updateDoc(chDoc(ch.id),data);
    }catch(e){$("cpDueStatus").textContent="Couldn't save revision. Try again.";console.error(e);}
  }
  async function markRetry(ch,stage,onDate) {
    try {const f={};f["retries.d"+stage+".doneOn"]=onDate;await updateDoc(chDoc(ch.id),f);}
    catch(e){$("cpDueStatus").textContent="Couldn't save the follow-up.";console.error(e);}
  }
  function renderDay(plan) {
    $("cpViewDate").value=viewDate;
    $("cpDayTitle").textContent=nice(viewDate);
    $("cpNewTask").textContent=plannedTask(viewDate,plan);
    const due=$("cpDue");due.replaceChildren();
    let n=0,overdue=0;
    for(const ch of chapters) {
      if(!ch.studiedOn)continue;
      for(const stage of REVIEW_DAYS) {
        const dueOn=plus(ch.studiedOn,stage);
        if(dueOn<=viewDate && !ch.reviews?.["d"+stage]){
          n++; if(dueOn<viewDate)overdue++;
          const row=make("div","cp-task");
          const info=make("div","cp-grow");
          info.appendChild(make("b","",ch.title));
          info.appendChild(make("div","muted",subName(ch.topic)+" · Revision "+REVIEW_DAYS.indexOf(stage)+1+" · Due "+nice(dueOn)+(dueOn<viewDate?" (overdue)":"")));
          const rating=make("select");rating.setAttribute("aria-label","Revision difficulty for "+ch.title);
          [["okay","Okay"],["easy","Easy"],["hard","Difficult"]].forEach(([v,l])=>{
            const op=make("option","",l);op.value=v;rating.appendChild(op);
          });
          const btn=make("button","pill","Mark reviewed");btn.dataset.review=ch.id+":"+stage;
          const future = viewDate > today();
          if(future){btn.disabled=true;btn.title="Complete revisions on or after their due date.";rating.disabled=true;}
          btn.onclick=()=>markReview(ch,stage,rating.value,today());
          row.append(info,rating,btn);due.appendChild(row);
        }
        const retry=ch.retries?.["d"+stage];
        if(retry?.dueOn && !retry.doneOn && retry.dueOn<=viewDate){
          n++;if(retry.dueOn<viewDate)overdue++;
          const row=make("div","cp-task");
          const info=make("div","cp-grow");
          info.appendChild(make("b","",ch.title));
          info.appendChild(make("div","muted",subName(ch.topic)+" · Extra practice (marked difficult) · Due "+nice(retry.dueOn)));
          const btn=make("button","pill","Done");
          if(viewDate>today()){btn.disabled=true;btn.title="Complete follow-up practice on the actual day.";}
          btn.onclick=()=>markRetry(ch,stage,today());
          row.append(info,btn);due.appendChild(row);
        }
      }
    }
    if(!n)due.appendChild(make("p","muted",loading?"Loading saved chapters…":"No outstanding revisions for this date."));
    $("cpDueCount").textContent=n+(overdue?" outstanding · "+overdue+" overdue":" outstanding");
  }
  function renderSummary(plan) {
    const {cfg,mockStart}=plan;
    if(document.activeElement!==$("cpStart")) $("cpStart").value=cfg.start;
    if(document.activeElement!==$("cpMocks")) $("cpMocks").value=String(cfg.mocks||12);
    const total=diff(cfg.start,cfg.exam);
    const box=$("cpSummary");box.replaceChildren();
    const stats=[
      [Math.max(0,total),"Days until exam"],
      [cfg.studyDays,"Study days"],
      [cfg.mocks,"Final mock/review days"],
      [chapters.length,"Chapters logged"]
    ];
    for(const [value,label] of stats) {
      const d=make("div","cp-stat");
      d.append(make("strong","",String(value)),make("span","muted",label));
      box.appendChild(d);
    }
    $("cpWindow").textContent=total<=0 ? "Set an exam date after the plan start date." :
      "New study "+nice(cfg.start)+" – "+nice(plus(mockStart,-1))+
      " · Mocks "+nice(mockStart)+" – "+nice(plus(cfg.exam,-1))+
      " · Exam "+nice(cfg.exam)+(state().cfa?.examDate?"":" (assumed; set your exact date in CFA Today).");
  }
  async function setDifficulty(k,value) {
    const n=Number(value);
    try{await setDoc(planDoc(),{plannerDifficulties:{[k]:n}},{merge:true});}
    catch(err){$("cpSettingsStatus").textContent="Could not save difficulty setting.";console.error(err);}
  }
  function renderSubjects(plan) {
    const box=$("cpSubjects");box.replaceChildren();
    for(const row of plan.entries){
      const div=make("div","cp-subject");
      const name=make("div","cp-grow");
      name.append(make("b","",row.name),make("div","muted","2027 exam weight ~"+row.weight+"% · "+Math.round(row.progress*100)+"% recorded progress"));
      const inv=inventory(row.key);
      const dates=make("div","cp-subject-dates",
        "~"+perChapter(row.key,plan)+" study days/chapter"+(inv.known?" · "+inv.known+" chapters":" · 8 provisional chapters"));
      const days=make("b","cp-days",row.days+" days");
      const difficulty=make("select");
      difficulty.setAttribute("aria-label","Difficulty for "+row.name);
      for(let i=1;i<=5;i++){const op=make("option","",i+" / 5");op.value=String(i);difficulty.appendChild(op);}
      difficulty.value=String(row.difficulty);
      difficulty.onchange=()=>setDifficulty(row.key,difficulty.value);
      div.append(name,days,dates,difficulty);box.appendChild(div);
    }
  }
  function renderChapters() {
    const box=$("cpChapters");box.replaceChildren();
    const f=$("cpFilter").value;
    const list=chapters.filter(c=>f==="all"||c.topic===f).sort((a,b)=>(b.studiedOn||"").localeCompare(a.studiedOn||"") || (a.title||"").localeCompare(b.title||""));
    if(!list.length) {box.appendChild(make("p","muted",loading?"Loading chapters…":"No chapters logged yet. Add the first one above."));return;}
    for(const ch of list) {
      const next=REVIEW_DAYS.find(stage=>!ch.reviews?.["d"+stage]);
      const count=REVIEW_DAYS.filter(stage=>!!ch.reviews?.["d"+stage]).length;
      const item=make("div","cp-chapter");
      const left=make("div","cp-grow");
      left.append(make("b","",ch.title),make("div","muted",
        subName(ch.topic)+" · ~"+perChapter(ch.topic,allocate())+" study days"));
      const status=make("div","muted",ch.studiedOn
        ? "Studied "+nice(ch.studiedOn)+" · "+count+"/4 reviews done"+
          (next?" · Next "+nice(plus(ch.studiedOn,next)):" · All reviews completed")
        : "Not yet studied · You choose when to start");
      left.appendChild(status);
      if(ch.notes)left.appendChild(make("div","muted",ch.notes));
      const controls=make("div","cp-actions");
      if(!ch.studiedOn){
        const complete=make("button","pill","Mark studied today");
        complete.onclick=async()=>{
          complete.disabled=true;
          try{await updateDoc(chDoc(ch.id),{studiedOn:today()});}
          catch(e){$("cpMsg").textContent="Could not mark this chapter studied.";complete.disabled=false;}
        };
        controls.appendChild(complete);
      }
      const remove=make("button","ghost","Remove");
      remove.setAttribute("aria-label","Remove "+ch.title);
      remove.onclick=async()=>{
        if(!confirm('Remove "'+ch.title+'" and its revision history?'))return;
        remove.disabled=true;
        try{await deleteDoc(chDoc(ch.id));}
        catch(e){$("cpMsg").textContent="Couldn't remove the chapter.";remove.disabled=false;}
      };
      controls.appendChild(remove);
      item.append(left,controls);box.appendChild(item);
      if(box.children.length>=60)break;
    }
    $("cpChapterCount").textContent=list.length+" chapters"+(list.length>60?" (showing 60)":"");
  }
  function render() {
    if(!initialized || !state().uid)return;
    const cfg=configuration();
    const focused=document.activeElement;
    if(focused!==$("cpStart"))$("cpStart").value=cfg.start;
    if(focused!==$("cpMocks"))$("cpMocks").value=String(cfg.mocks||12);
    showSuggestions();
    const plan=allocate();
    renderSummary(plan);
    renderSubjects(plan);
    renderDay(plan);
    renderChapters();
  }
  initUI();
  return {start,render};
}