'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import api from '@/services/api';

const path = '/authoring';
const field = 'mt-1 w-full rounded-md border border-slate-300 bg-white px-3 py-2 text-slate-900';
const primary = 'rounded-md bg-slate-900 px-4 py-2 font-medium text-white disabled:opacity-50';
const secondary = 'rounded-md border border-slate-300 px-3 py-2 text-sm disabled:opacity-50';
const choice = (text='')=>({text,isCorrect:false});
const blankQuestion = () => ({title:'',prompt:'',subject:'General',category:'General',difficulty:'medium',type:'mcq',
  marks:1,negativeMarks:0,options:[choice(),choice()],correctAnswer:'',tags:[]});
const blankExam = () => ({title:'',description:'',subject:'General',durationMinutes:60,passingMarks:0,questions:[]});
const types = {mcq:'Multiple choice',true_false:'True / False',short_answer:'Short answer',descriptive:'Descriptive'};

function Field({label, children}) {
  return <label className="block text-sm font-medium">{label}{children}</label>;
}
function text(value, set, opts={}) {
  return <input className={field} value={value} onChange={e=>set(e.target.value)} {...opts}/>;
}
function num(value,set,props={}) {
  return text(value,set,{type:'number',step:0.01,min:0,required:true,...props});
}
function select(value,set,values) {
  return <select className={field} value={value} onChange={e=>set(e.target.value)}>
    {Object.entries(values).map(([v,label])=><option key={v} value={v}>{label}</option>)}
  </select>;
}
async function list(resource) {
  const rows=[];
  for(let page=1;;page++) {
    const {data,pagination}=await api.get(path+'/'+resource,{params:{page}});
    rows.push(...data);
    if(!pagination.hasNext) return rows;
  }
}

export default function Authoring() {
  const [tab,setTab]=useState('questions');
  const [questions,setQuestions]=useState([]);
  const [exams,setExams]=useState([]);
  const [q,setQuestion]=useState(blankQuestion);
  const [exam,setExam]=useState(blankExam);
  const [search,setSearch]=useState('');
  const [category,setCategory]=useState('');
  const [difficulty,setDifficulty]=useState('');
  const [tags,setTags]=useState('');
  const [selected,setSelected]=useState('');
  const [busy,setBusy]=useState(true);
  const [message,setMessage]=useState('');
  const [error,setError]=useState('');
  const [status,setStatus]=useState(0);
  const load=useCallback(async()=>{
    const [qs,es]=await Promise.all([list('questions'),list('exams')]);
    setQuestions(qs);setExams(es);
  },[]);
  function errorFrom(e) { setError(e.message || 'Request failed.');setStatus(e.status || 0); }
  useEffect(()=>{load().catch(errorFrom).finally(()=>setBusy(false));},[load]);
  const setQ=(key,value)=>setQuestion(prev=>({...prev,[key]:value}));
  const setE=(key,value)=>setExam(prev=>({...prev,[key]:value}));
  const byId=new Map(questions.map(item=>[item._id,item]));
  const total=exam.questions.reduce((sum,row)=>sum+Number(row.marksOverride===''||row.marksOverride==null ? byId.get(row.question)?.marks||0 :row.marksOverride),0);
  const updateChoice=(i,k,v)=>setQ('options',q.options.map((o,j)=>i===j ? {...o,[k]:v} : o));
  const editQuestion=(item)=>{setQuestion(item);setTags((item.tags||[]).join(', '));setMessage('');setError('');};
  const resetQuestion=()=>{setQuestion(blankQuestion());setTags('');};
  const request=async(fn,note)=>{
    setBusy(true);setMessage('');setError('');setStatus(0);
    try {await fn();setMessage(note);await load();} catch(e){errorFrom(e);} finally {setBusy(false);}
  };
  function saveQuestion(e) {
    e.preventDefault();
    const body={...q,marks:Number(q.marks),negativeMarks:q.type==='descriptive' ? 0 : Number(q.negativeMarks),tags:tags.split(',').map(t=>t.trim()).filter(Boolean)};
    request(async()=>{if(q._id) await api.put(path+'/questions/'+q._id,body);else await api.post(path+'/questions',body);resetQuestion();},'Question saved.');
  }
  function saveExam(e) {
    e.preventDefault();
    const body={...exam,durationMinutes:Number(exam.durationMinutes),passingMarks:Number(exam.passingMarks),
      questions:exam.questions.map(row=>({question:row.question,marksOverride:row.marksOverride===''||row.marksOverride==null ? null :Number(row.marksOverride)}))};
    request(async()=>{if(exam._id) await api.put(path+'/exams/'+exam._id,body);else await api.post(path+'/exams',body);setExam(blankExam());},'Draft exam saved.');
  }
  function move(i,delta) {
    const next=[...exam.questions], j=i+delta;
    if(j<0||j>=next.length)return;
    [next[i],next[j]]=[next[j],next[i]];setE('questions',next);
  }
  const visible=questions.filter(item=>(!difficulty||item.difficulty===difficulty)&&(!category||item.category===category)&&
    (item.title+' '+item.prompt+' '+item.subject).toLowerCase().includes(search.trim().toLowerCase()));
  const blocked=status===401||status===403;
  return <div className="space-y-5">
    <div>
      <h2 className="text-2xl font-bold">Question Bank & Exam Management</h2>
      <p className="text-sm text-slate-600">Manage reusable questions and put together draft exams.</p>
    </div>
    {error&&<p role="alert" className="rounded border border-red-300 bg-red-50 p-3 text-sm text-red-800">{error}{blocked&&<> <Link className="underline" href="/login">Sign in as an examiner or admin</Link>.</>}</p>}
    {message&&<p role="status" className="rounded border border-green-300 bg-green-50 p-3 text-sm text-green-800">{message}</p>}
    {blocked ? null : <>
    <div className="flex flex-wrap gap-2" aria-label="Authoring sections">
      <button className={tab==='questions'?primary:secondary} onClick={()=>setTab('questions')} aria-pressed={tab==='questions'}>Question bank</button>
      <button className={tab==='exams'?primary:secondary} onClick={()=>setTab('exams')} aria-pressed={tab==='exams'}>Exam blueprints</button>
    </div>
    {tab==='questions' ? <div className="grid items-start gap-5 xl:grid-cols-2">
      <form onSubmit={saveQuestion} className="space-y-3 rounded-xl border bg-white p-5">
        <h3 className="text-lg font-semibold">{q._id?'Edit question':'New question'}</h3>
        <Field label="Title">{text(q.title,v=>setQ('title',v),{required:true,maxLength:200})}</Field>
        <Field label="Prompt"><textarea className={field} value={q.prompt} required maxLength={8000} onChange={e=>setQ('prompt',e.target.value)}/></Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Subject">{text(q.subject,v=>setQ('subject',v),{required:true,maxLength:100})}</Field>
          <Field label="Category">{text(q.category??'General',v=>setQ('category',v),{required:true,maxLength:100})}</Field>
          <Field label="Difficulty">{select(q.difficulty,v=>setQ('difficulty',v),{easy:'Easy',medium:'Medium',hard:'Hard'})}</Field>
          <Field label="Question type">{select(q.type,v=>setQuestion(prev=>({...prev,type:v,options:v==='true_false'?[choice('True'),choice('False')]:[choice(),choice()],correctAnswer:''})),types)}</Field>
          <Field label="Marks">{num(q.marks,v=>setQ('marks',v),{min:0.01,max:10000})}</Field>
          {q.type!=='descriptive'&&<Field label="Wrong-answer penalty">{num(q.negativeMarks,v=>setQ('negativeMarks',v),{max:10000})}</Field>}
        </div>
        {['mcq','true_false'].includes(q.type)&&<fieldset className="space-y-2">
          <legend className="text-sm font-medium">Answer choices (mark the correct ones)</legend>
          {q.options.map((o,i)=><div className="flex items-end gap-2" key={i}>
            <div className="flex-1"><Field label={'Choice '+(i+1)}>{text(o.text,v=>updateChoice(i,'text',v),{required:true,maxLength:500,readOnly:q.type==='true_false'})}</Field></div>
            <label className="flex h-10 items-center gap-1 text-sm"><input type={q.type==='true_false'?'radio':'checkbox'} name={q.type==='true_false'?'correct-boolean':undefined} checked={o.isCorrect} onChange={e=>q.type==='true_false'?setQ('options',q.options.map((item,j)=>({...item,isCorrect:j===i}))):updateChoice(i,'isCorrect',e.target.checked)}/>Correct</label>
            {q.type==='mcq'&&q.options.length>2&&<button className={secondary} type="button" aria-label={'Remove choice '+(i+1)} onClick={()=>setQ('options',q.options.filter((_,j)=>j!==i))}>Remove</button>}
          </div>)}
          {q.type==='mcq'&&q.options.length<8&&<button className={secondary} type="button" onClick={()=>setQ('options',[...q.options,choice()])}>Add choice</button>}
        </fieldset>}
        {q.type==='short_answer'&&<Field label="Expected answer">{text(q.correctAnswer,v=>setQ('correctAnswer',v),{required:true,maxLength:1000})}</Field>}
        {q.type==='descriptive'&&<p className="text-sm text-slate-600">Descriptive answers are sent for manual evaluation.</p>}
        <Field label="Tags (comma-separated)">{text(tags,setTags)}</Field>
        <div className="flex gap-2"><button className={primary} disabled={busy}>Save question</button>{q._id&&<button className={secondary} type="button" onClick={resetQuestion}>Cancel</button>}</div>
      </form>
      <section className="space-y-3 rounded-xl border bg-white p-5">
        <h3 className="text-lg font-semibold">Saved questions ({visible.length})</h3>
        <Field label="Search questions">{text(search,setSearch,{type:'search'})}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Filter by category">{select(category,setCategory,Object.fromEntries([['','All categories'],...[...new Set(questions.map(i=>i.category||'General'))].sort().map(v=>[v,v])]))}</Field>
          <Field label="Filter by difficulty">{select(difficulty,setDifficulty,{'':'All levels',easy:'Easy',medium:'Medium',hard:'Hard'})}</Field>
        </div>
        {!visible.length&&<p className="text-sm text-slate-500">{busy?'Loading…':'No matching questions.'}</p>}
        {visible.map(item=><article className="rounded border p-3" key={item._id}>
          <h4 className="break-words font-semibold">{item.title}</h4>
          <p className="text-xs text-slate-600">{item.category||'General'} · {item.difficulty} · {types[item.type]} · {item.marks} marks</p>
          <div className="mt-2 flex gap-2"><button className={secondary} onClick={()=>editQuestion(item)}>Edit</button>
            <button className={secondary} disabled={busy} onClick={()=>{if(window.confirm('Remove this question from the bank? Saved exam snapshots are preserved.'))request(async()=>{await api.delete(path+'/questions/'+item._id);if(q._id===item._id)resetQuestion();},'Question removed from the bank.');}}>Delete</button></div>
        </article>)}
      </section>
    </div> : <div className="grid items-start gap-5 xl:grid-cols-2">
      <form onSubmit={saveExam} className="space-y-3 rounded-xl border bg-white p-5">
        <h3 className="text-lg font-semibold">{exam._id?'Edit draft exam':'New draft exam'}</h3>
        <Field label="Exam title">{text(exam.title,v=>setE('title',v),{required:true,maxLength:200})}</Field>
        <Field label="Description"><textarea className={field} value={exam.description} maxLength={5000} onChange={e=>setE('description',e.target.value)}/></Field>
        <Field label="Subject">{text(exam.subject,v=>setE('subject',v),{required:true,maxLength:100})}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Duration (minutes)">{num(exam.durationMinutes,v=>setE('durationMinutes',v),{step:1,min:1,max:1440})}</Field>
          <Field label="Passing marks">{num(exam.passingMarks,v=>setE('passingMarks',v),{max:10000})}</Field>
        </div>
        <h4 className="font-semibold">Blueprint</h4>
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1"><Field label="Pick a question">{select(selected,setSelected,Object.fromEntries([['','Select a question'],...questions.filter(item=>!exam.questions.some(r=>r.question===item._id)).map(item=>[item._id,item.title+' ('+item.marks+' marks)'])]))}</Field></div>
          <button type="button" className={secondary} disabled={!selected||exam.questions.some(r=>r.question===selected)||!byId.has(selected)||exam.questions.length>=100} onClick={()=>{setE('questions',[...exam.questions,{question:selected,marksOverride:''}]);setSelected('');}}>Add</button>
        </div>
        <ol className="space-y-2">
          {exam.questions.map((row,i)=><li key={row.question} className="space-y-2 rounded border p-3">
            <p className="break-words text-sm font-semibold">{i+1}. {byId.get(row.question)?.title||'Removed question (replace before saving)'}</p>
            <Field label={'Marks override for question '+(i+1)}>{num(row.marksOverride??'',v=>setE('questions',exam.questions.map((r,j)=>i===j?{...r,marksOverride:v}:r)),{required:false,min:0.01,max:10000,placeholder:'Use question marks'})}</Field>
            <div className="flex flex-wrap gap-2">
              <button className={secondary} type="button" disabled={!i} onClick={()=>move(i,-1)}>Move up</button>
              <button className={secondary} type="button" disabled={i===exam.questions.length-1} onClick={()=>move(i,1)}>Move down</button>
              <button className={secondary} type="button" onClick={()=>setE('questions',exam.questions.filter((_,j)=>i!==j))}>Remove</button>
            </div>
          </li>)}
        </ol>
        <p className="text-sm" aria-live="polite">Total: {Number(total.toFixed(2))} marks</p>
        <div className="flex gap-2"><button className={primary} disabled={busy||!exam.questions.length}>Save draft exam</button>{exam._id&&<button className={secondary} type="button" onClick={()=>setExam(blankExam())}>Cancel</button>}</div>
      </form>
      <section className="space-y-3 rounded-xl border bg-white p-5">
        <h3 className="text-lg font-semibold">Saved exams ({exams.length})</h3>
        {!exams.length&&<p className="text-sm text-slate-500">{busy?'Loading…':'No exams yet.'}</p>}
        {exams.map(item=><article key={item._id} className="rounded border p-3">
          <h4 className="break-words font-semibold">{item.title}</h4>
          <p className="mb-2 text-xs text-slate-600">{item.status} · {item.questions.length} questions · {item.totalMarks} marks · {item.durationMinutes} min</p>
          {item.status==='draft'&&<button className={secondary} onClick={()=>{setExam({...item,questions:[...item.questions].sort((a,b)=>a.order-b.order)});setSelected('');setError('');setMessage('');}}>Edit draft</button>}
        </article>)}
      </section>
    </div>}
    </>}
  </div>;
}
