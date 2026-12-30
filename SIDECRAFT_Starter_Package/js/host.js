(() => {
 const link=document.getElementById("host-apk-download");
 const status=document.getElementById("host-apk-status");
 const apk="/downloads/BREVIMO-HOST-0.1.0-debug.apk";
 let tries=0;
 async function check(){
  tries++;
  try{
   const response=await fetch(apk,{method:"HEAD",cache:"no-store"});
   if(response.ok){
    link.href=apk;link.removeAttribute("aria-disabled");link.removeAttribute("tabindex");
    link.innerHTML='Download APK <span>↓</span>';
    const size=Number(response.headers.get("content-length")||0);
    status.textContent="APK ready · Android 8.0+ · "+(size?Math.max(1,Math.round(size/1048576))+" MB · ":"")+"Debug-signed build";
    return;
   }
  }catch(_){}
  link.setAttribute("aria-disabled","true");link.setAttribute("tabindex","-1");
  link.textContent="APK build in progress";
  status.textContent="The native Android build is not published yet. This page will activate the download when the APK is available.";
  if(tries<24)setTimeout(check,10000);
 }
 check();
})();