const KEY='latefee.claims.v1';let memory=[];
export function loadClaims(){try{const list=JSON.parse(localStorage.getItem(KEY)||'[]');return Array.isArray(list)?list.filter(c=>c&&c.id&&c.input):[]}catch{return memory}}
function write(list){memory=list;try{localStorage.setItem(KEY,JSON.stringify(list));return true}catch{return false}}
export function saveClaim(claim){const list=loadClaims().filter(c=>c.id!==claim.id);return write([claim,...list].slice(0,20))}
export const removeClaim=id=>write(loadClaims().filter(c=>c.id!==id));
export const clearClaims=()=>write([]);
