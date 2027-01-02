const KEY='latefee.theme';const root=document.documentElement;
try{const t=localStorage.getItem(KEY);if(t==='dark'||t==='light')root.dataset.theme=t}catch{}
addEventListener('DOMContentLoaded',()=>{document.getElementById('lf-theme')?.addEventListener('click',()=>{const dark=root.dataset.theme?root.dataset.theme==='dark':matchMedia('(prefers-color-scheme: dark)').matches;root.dataset.theme=dark?'light':'dark';try{localStorage.setItem(KEY,root.dataset.theme)}catch{}})});
