window.SidecraftShareCard={create(result){
 const canvas=document.createElement("canvas");canvas.width=1200;canvas.height=630;const c=canvas.getContext("2d");
 c.fillStyle="#f7f7f4";c.fillRect(0,0,1200,630);
 c.fillStyle="#252b22";c.fillRect(0,0,1200,14);
 c.fillStyle="#71805f";c.font="600 24px Arial";c.fillText("SIDECRAFT.",78,92);
 c.fillStyle="#8a9184";c.font="16px Arial";c.fillText("X-RAY / ANALYSIS SNAPSHOT",78,132);
 c.fillStyle="#252820";c.font="52px Georgia";const title=String(result.verdict||"A closer look").slice(0,52);c.fillText(title,78,225);
 c.fillStyle="#71805f";c.font="bold 112px Georgia";c.fillText(String(result.score??"—"),78,385);
 c.fillStyle="#7a8275";c.font="20px Arial";c.fillText("/ 100  ·  "+String(result.score_label||"Signal score"),245,380);
 c.strokeStyle="#dfe4da";c.lineWidth=2;c.beginPath();c.moveTo(78,435);c.lineTo(1122,435);c.stroke();
 c.fillStyle="#4e5749";c.font="22px Arial";const traps=(result.hidden_traps||[]).slice(0,2);traps.forEach((t,i)=>c.fillText("• "+String(t).replace(/\s+/g," ").slice(0,80),78,490+i*38));
 c.fillStyle="#92998d";c.font="16px Arial";c.fillText("Made on sidecraft.devs.li · AI-generated analysis, verify important claims independently",78,590);
 return new Promise(resolve=>canvas.toBlob(resolve,"image/png"));
}};
