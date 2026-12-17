// Supply the kit's delegate for builds without the generated JS runtime.
export const eventAliases: Readonly<Record<string,string>> = Object.freeze({tool_start:'task_start',tool_success:'task_complete',tool_error:'task_error'});
let installed=false;
export function installShipsiteFunnel(track:(name:string,props:Record<string,string|number|boolean>)=>void,mayReport=()=>true){
  if(installed || typeof document==='undefined') return;
  installed=true;
  const report=(el:HTMLElement,name:string)=>{
    if(!mayReport()) return;
    const {shipsiteMoment,shipsitePaywall,shipsiteOffer,product,variant}=el.dataset;
    track(name,{where:shipsiteMoment||shipsitePaywall||'page',offer:shipsiteOffer||'',tier:product||'',variant:variant||''});
  };
  document.addEventListener('click',event=>{
    const cta=event.target instanceof Element && event.target.closest<HTMLElement>('[data-shipsite-cta]');
    if(cta) report(cta,'cta_click');
  },true);
  const seen=new WeakSet<Element>();
  const visible=new IntersectionObserver(entries=>{
    for(const entry of entries) if(entry.isIntersecting && entry.target instanceof HTMLElement){
      visible.unobserve(entry.target);report(entry.target,'paywall_shown');
    }
  });
  const watch=()=>document.querySelectorAll('[data-shipsite-paywall]').forEach(el=>{if(!seen.has(el)){seen.add(el);visible.observe(el)}});
  watch();new MutationObserver(watch).observe(document.body,{subtree:true,childList:true});
}
