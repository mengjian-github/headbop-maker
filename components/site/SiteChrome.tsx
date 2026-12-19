'use client';
import {AccountArea,refreshAccount} from "@/components/AccountArea";
import {useEffect,useState} from "react";
import {usePathname} from 'next/navigation';
import type { SiteConfig } from '@/lib/site-config';
import {Header,Footer} from '@/components/Layout';

type Props={config:SiteConfig;currentPath?:string};
function Brand({config}:Props){
  return <a className="hb-brand" href="/">{config.brandLogo && <img width="34" height="34" src={config.brandLogo} alt=""/>}{config.brandName}</a>
}
export function SiteHeader({config,currentPath:fallback}:Props){
  const currentPath=usePathname() || fallback || '/';
  return <><Header actions={<Visitor/>} className="hb-header" brand={<Brand config={config}/>} links={config.nav.map(link=><a key={link.href} href={link.href} aria-current={currentPath===link.href?'page':undefined}>{link.label}</a>)}/><LoginStatus/></>;
}
export function SiteFooter({config,currentPath='/'}:Props){
  return <Footer className="hb-footer" smallprint={<p className="hb-footer-note">{config.footerNote}</p>}>
    <div className="hb-footer-brand"><Brand config={config}/></div>
    {config.footerGroups?.map(group=><div key={group.title}><h2>{group.title}</h2><ul>{group.links.map(link=><li key={link.href}><a href={link.href} aria-current={currentPath===link.href?'page':undefined}>{link.label}</a></li>)}</ul></div>)}
  </Footer>
}
function Visitor(){
 useEffect(()=>{
   const update=()=>void refreshAccount();
   function openSeparately(event: MouseEvent){
     const link=event.target instanceof Element && event.target.closest('a[data-shipsite-google-login]');
     if(link instanceof HTMLAnchorElement && link.pathname==='/api/auth/google/start'){
       link.target='_blank';
       link.rel='noopener';
     }
   }
   document.addEventListener('click',openSeparately,true);
   window.addEventListener('focus',update);
   return ()=>{
     document.removeEventListener('click',openSeparately,true);
     window.removeEventListener('focus',update);
   };
 },[]);
 return <AccountArea className="hb-visitor" labels={{signIn:"Sign in with Google",comingSoon:"Google sign-in unavailable"}}/>;
}
function LoginStatus(){
 const [issue,setIssue]=useState('');
 useEffect(()=>{setIssue(new URLSearchParams(location.search).get('sign_in')||'');},[]);
 return issue ? <p className="ss-container hb-login-status" role="status">{issue==='google_auth_not_configured'?'Google sign-in is not configured yet.':'Sign-in was not completed.'} You can edit without signing in.</p> : null;
}
