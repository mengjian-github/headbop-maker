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
function installHeaderDismiss() {
  const openMenu = () => document.querySelector<HTMLDetailsElement>('.hb-header .ss-header-menu[open]');
  const onEscape = (event: KeyboardEvent) => {
    if (event.key !== 'Escape' || event.defaultPrevented) return;
    const menu = openMenu();
    if (!menu || !(event.target instanceof Node && menu.contains(event.target))) return;
    event.preventDefault();
    menu.open = false;
    menu.querySelector('summary')?.focus({ preventScroll: true });
  };
  const onOutside = (event: PointerEvent) => {
    const menu = openMenu();
    if (menu && event.target instanceof Node && !menu.contains(event.target)) menu.open = false;
  };
  document.addEventListener('keydown', onEscape);
  document.addEventListener('pointerdown', onOutside);
  return () => {
    document.removeEventListener('keydown', onEscape);
    document.removeEventListener('pointerdown', onOutside);
  };
}

export function SiteHeader({config,currentPath:fallback}:Props){
  useEffect(installHeaderDismiss, []);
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
   window.addEventListener('focus',update);
   return ()=>{
     window.removeEventListener('focus',update);
   };
 },[]);
 return <AccountArea className="hb-visitor" labels={{signIn:"Sign in with Google",comingSoon:"Sign-in unavailable"}}/>;
}
function LoginStatus(){
 const [issue,setIssue]=useState('');
 useEffect(()=>{setIssue(new URLSearchParams(location.search).get('sign_in')||'');},[]);
 return issue ? <p className="ss-container hb-login-status" role="status">{issue==='google_auth_not_configured'?'Google sign-in is not configured yet.':'Sign-in was not completed.'} You can edit without signing in.</p> : null;
}
