import {CONFIG} from './config.js';
export function track(event,rule=''){if(!CONFIG.analytics||!location.protocol.startsWith('http'))return;try{navigator.sendBeacon('/api/latefee/event',new Blob([JSON.stringify({e:event,r:rule})],{type:'application/json'}))}catch{}}
