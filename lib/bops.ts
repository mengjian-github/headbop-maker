const drawings = [
  {key:'cat', name:'Headphone cat', tempo:120, power:65, y:38, w:84, h:38},
  {key:'robot', name:'Robot', tempo:100, power:50, y:38, w:82, h:39},
  {key:'owl', name:'Owl', tempo:80, power:35, y:41, w:74, h:36},
  {key:'fox', name:'Fox', tempo:140, power:70, y:39, w:80, h:40},
  {key:'panda', name:'Panda', tempo:90, power:45, y:39, w:82, h:38},
];
export const bops = drawings.flatMap(({key,name,...settings})=>[1,4].map(heads=>({
  id:`${key}-${heads}`, url:`/bops/${key}.svg`, name,
  label:`${name} · ${heads===1?'Single head':'Four heads'}`,
  options:{...settings,x:50,heads}
})));
export type Bop = typeof bops[number];
