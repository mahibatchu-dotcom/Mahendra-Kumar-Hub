// Installable PWA support for Android, tablets, and desktop.
(() => {
  let installPrompt=null;
  const button=document.getElementById("installApp");
  const standalone=()=>window.matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
  if("serviceWorker" in navigator && window.isSecureContext){
    window.addEventListener("load",()=>{
      navigator.serviceWorker.register("./sw.js",{scope:"./"}).catch(err=>{
        console.warn("App shell could not be cached:",err);
      });
    },{once:true});
  }
  window.addEventListener("beforeinstallprompt", event=>{
    event.preventDefault();
    installPrompt=event;
    if(button && !standalone())button.hidden=false;
  });
  window.addEventListener("appinstalled",()=>{
    installPrompt=null;
    if(button)button.hidden=true;
  });
  if(button)button.addEventListener("click",async()=>{
    const prompt=installPrompt;installPrompt=null;
    if(!prompt)return;
    button.hidden=true;
    try{
      await prompt.prompt();
      const result=await prompt.userChoice;
      if(result?.outcome!=="accepted" && !standalone())button.hidden=false;
    }catch(err){
      console.warn("Install request was dismissed:",err);
      if(!standalone())button.hidden=false;
    }
  });
})();
