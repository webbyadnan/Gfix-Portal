import { useEffect, useRef, useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { expoApiClient } from '../../api/client';

const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
export default function ExpoAgreement({ text, version }: { text: string; version: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const drawing = useRef(false);
  const hasInk = useRef(false);
  const client = useQueryClient();
  const [selected, setSelected] = useState(['Mon','Tue','Wed','Thu','Fri','Sat','Sun']);
  const [start, setStart] = useState('09:00');
  const [end, setEnd] = useState('17:00');
  const [error, setError] = useState('');
  useEffect(() => { const ctx = canvas.current?.getContext('2d'); if (ctx) { ctx.strokeStyle = '#143a31'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; } }, []);
  const point = (e: React.PointerEvent<HTMLCanvasElement>) => { const box = e.currentTarget.getBoundingClientRect(); return { x:(e.clientX-box.left)*e.currentTarget.width/box.width, y:(e.clientY-box.top)*e.currentTarget.height/box.height }; };
  const down = (e: React.PointerEvent<HTMLCanvasElement>) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; hasInk.current=true; const p=point(e); const ctx=e.currentTarget.getContext('2d'); ctx?.beginPath(); ctx?.moveTo(p.x,p.y); };
  const move = (e: React.PointerEvent<HTMLCanvasElement>) => { if (!drawing.current) return; const p=point(e); const ctx=e.currentTarget.getContext('2d'); ctx?.lineTo(p.x,p.y); ctx?.stroke(); hasInk.current=true; };
  const clear = () => { canvas.current?.getContext('2d')?.clearRect(0,0,canvas.current.width,canvas.current.height); hasInk.current=false; };
  const mutation = useMutation({ mutationFn: async () => {
    const workingDays = [...new Set([...selected, 'Sat', 'Sun'])];
    if (!start || !end) throw new Error('Set both your start and finish time.');
    if (end <= start) throw new Error('Your finish time must be later than your start time.');
    if (!hasInk.current) throw new Error('Draw your signature before accepting the agreement.');
    const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Karachi';
    await expoApiClient.post('/api/expo/agreement', {workingDays,workStart:start,workEnd:end,workingHours:{start,end},timeZone,signatureData:canvas.current?.toDataURL('image/png')});
  }, onSuccess:()=>client.invalidateQueries({queryKey:['malakand-expo']}), onError:e=>setError(e instanceof Error?e.message:'Could not save agreement.') });
  return <div className="expo-agreement"><div className="expo-agreement-sheet"><span className="expo-modal-kicker">MALAKAND EXPO / PARTICIPATION</span><h1>Before we begin.</h1><p className="expo-agreement-intro">Review the expectations, choose the hours you can commit to, and sign below. A copy will be kept with your project record.</p><div className="expo-agreement-text"><span>AGREEMENT / {version}</span><p>{text}</p></div><div className="expo-agreement-hours"><h2>Your working schedule</h2><p>Saturday and Sunday are required. On other days, choose the hours you expect to be available for project work.</p><div className="expo-day-list">{days.map(d=>{const required=d==='Sat'||d==='Sun';return <button key={d} type="button" disabled={required} className={selected.includes(d)?'selected':''} onClick={()=>setSelected(v=>v.includes(d)?v.filter(x=>x!==d):[...v,d])}>{d}{required&&<small>Required</small>}</button>})}</div><div className="expo-form-row"><label>From <div className="fw"><input type="time" value={start} onChange={e=>setStart(e.target.value)}/></div></label><label>Until <div className="fw" style={{ '--dl': '-2s' } as React.CSSProperties}><input type="time" value={end} onChange={e=>setEnd(e.target.value)}/></div></label></div><small>Keep these working hours up to date in Slack so you do not miss project notifications. Weekend meeting links will be shared here and in Slack.</small></div><div className="expo-signature-head"><h2>Draw your signature</h2><button type="button" onClick={clear}>Clear</button></div><canvas ref={canvas} width={900} height={220} onPointerDown={down} onPointerMove={move} onPointerUp={()=>drawing.current=false} onPointerCancel={()=>drawing.current=false} aria-label="Signature drawing area"/><p className="expo-agreement-note">By signing, you acknowledge the agreement and your selected working schedule.</p>{error && <p role="alert" className="expo-agreement-error">{error}</p>}<button className="expo-submit" disabled={mutation.isPending} onClick={()=>{setError('');mutation.mutate()}}>{mutation.isPending?'Saving…':'Sign and enter workspace'}</button></div></div>;
}
