import { useEffect, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import Editor from '@monaco-editor/react';
import EvaluationResults from '../components/EvaluationResults';
import Sidebar from '../components/Sidebar';
import { api } from '../api/client';
import { useTheme } from '../theme/ThemeContext';
import '../monaco';
import './StudentsPage.css';

type Attempt = { id:number; code:string; language:string|null; status:string; score:number|null; max_score:number|null; submitted_at:string };
type Assignment = { id:number; title:string; course:string; history:Attempt[] };
type Student = { full_name:string; assignments:Assignment[] };
const points = (a:Attempt) => a.score === null || a.max_score === null ? '—' : `${a.score} / ${a.max_score}`;
const date = (a:Attempt) => new Date(a.submitted_at).toLocaleString('sk-SK');
export default function StudentAttemptsPage(){
 const {studentId,assignmentId,attemptId}=useParams();
 const [params]=useSearchParams(); const course=params.get('course')??'';
 const suffix=course?`?course=${encodeURIComponent(course)}`:'';
 const base=`/students/${studentId}/assignments/${assignmentId}/attempts`;
 const {theme}=useTheme();
 const [student,setStudent]=useState<Student|null>(null);
 const [loading,setLoading]=useState(true); const [error,setError]=useState('');
 const [tab,setTab]=useState('Zdrojový kód');
 useEffect(()=>{let active=true;setLoading(true);setError('');setStudent(null);api.get(`/students/${studentId}`,{params:course?{course_id:course}:{}}).then(({data})=>{if(active)setStudent(data);}).catch(()=>{if(active)setError('Údaje sa nepodarilo načítať.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[studentId,course]);
 useEffect(()=>{setTab('Zdrojový kód');},[attemptId]);
 const assignment=student?.assignments.find(a=>String(a.id)===assignmentId);
 const attempt=assignment?.history.find(a=>String(a.id)===attemptId);
 return <div className="ca-app-layout"><Sidebar/><main className="ca-dashboard-main"><div className="ca-page-topline">CODEASSESS / ŠTUDENTI / RIEŠENIA</div><header className="ca-dashboard-header"><div><p className="ca-eyebrow">{assignment?.course??'RIEŠENIA'}</p><h1>{attemptId?'Detail riešenia':'História odovzdaní'}<span className="ca-period">.</span></h1></div></header><div className="st-content">
 <Link className="ca-back-link" to={attemptId?base+suffix:`/students/${studentId}${suffix}`}>← {attemptId?'SPÄŤ NA POKUSY':'SPÄŤ NA DETAIL ŠTUDENTA'}</Link>
 {loading?<p>Načítavam...</p>:error?<p role="alert" className="ca-error">{error}</p>:!assignment||!student||(attemptId&&!attempt)?<p role="alert">Riešenie alebo zadanie neexistuje.</p>:<><h2>{assignment.title}</h2><p>{student.full_name} · {assignment.course}</p>{attempt?<><div className="st-attempt-meta"><span>Pokus: {assignment.history.length-assignment.history.indexOf(attempt)}</span><span>Odovzdané: {date(attempt)}</span><span>Jazyk: {attempt.language??'—'}</span></div><div className="st-attempt-tabs" role="tablist">{['Zdrojový kód','Výsledky testov','AI analýza','Plagiátorstvo'].map(t=><button key={t} role="tab" aria-selected={tab===t} onClick={()=>setTab(t)}>{t}</button>)}</div><div role="tabpanel">{tab==='Zdrojový kód'?<div className="st-attempt-editor"><Editor height="70vh" language={attempt.language??'plaintext'} value={attempt.code} theme={theme==='dark'?'vs-dark':'vs'} options={{readOnly:true,domReadOnly:true,automaticLayout:true,minimap:{enabled:false},scrollBeyondLastLine:false,lineNumbers:'on',wordWrap:'on'}}/></div>:tab==='Výsledky testov'?<EvaluationResults key={attempt.id} submissionId={attempt.id} teacher/>:<p>Táto funkcia zatiaľ nie je dostupná.</p>}</div></>:<div className="st-scroll"><table className="st-table"><thead><tr>{['Pokus','Odovzdané','Jazyk','Stav','Body','Akcie'].map(h=><th key={h}>{h}</th>)}</tr></thead><tbody>{assignment.history.map((a,i)=><tr key={a.id}><td>{assignment.history.length-i}</td><td>{date(a)}</td><td>{a.language??'—'}</td><td>{a.status}</td><td>{points(a)}</td><td><Link to={`${base}/${a.id}${suffix}`}>Zobraziť kód →</Link></td></tr>)}{!assignment.history.length&&<tr><td colSpan={6}>Žiadne odovzdania.</td></tr>}</tbody></table></div>}</>}
 </div></main></div>;
}
