'use client';
import {useState} from 'react';
import type {uiStringsFor} from '@/lib/ui-strings';
export function ReportForm({t}:{t:ReturnType<typeof uiStringsFor>}) {
 const [busy,setBusy]=useState(false), [status,setStatus]=useState('');
 return <form className="hb-report" data-shipsite-contact="" onSubmit={async event=>{
   event.preventDefault(); if(busy)return;
   const form=event.currentTarget;
   setBusy(true); setStatus('');
   try {
     const response=await fetch('/api/_site/contact',{method:'POST', headers:{'Content-Type':'application/json'},body:JSON.stringify(Object.fromEntries(new FormData(form)))});
     const data=await response.json();
     if(!response.ok || !data.ok){setStatus(data.message || t.contactError);return;}
     setStatus(t.contactSent);form.reset();
   }catch{setStatus(t.contactError)}finally{setBusy(false)}
 }}>
  <label>Name (optional)<input name="name" autoComplete="name" maxLength={120}/></label>
  <label>{t.contactEmail}<input name="email" type="email" required autoComplete="email" maxLength={254}/></label>
  <label>{t.contactMessage}<textarea name="message" required rows={6} maxLength={2000}/></label>
  <button type="submit" className="hb-primary" disabled={busy}>{busy?t.contactSending:t.contactSubmit}</button>
  <p data-shipsite-status="" role="status" aria-live="polite">{status}</p>
 </form>
}
