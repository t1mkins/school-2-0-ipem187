import {mountSettings} from '../prototypes/settings-1971/settings.js';
import styles from '../prototypes/settings-1971/settings.css';
import campus from '../prototypes/settings-1971/school.svg';

// Keep the settings styles out of the public site and the existing staff dialog.
export function schoolSettings({element,icons,tr,rpc,account,denied,changed,canLeave,published,active,feedback,summary}) {
  let host,editor,epoch=0,leaving=false;
  function clear(){
    epoch++;
    editor?.destroy();
    editor=null;
    host?.close();
    host?.remove();
    host=null;
    leaving=false;
  }
  function motion(reverse){
    return host.animate([{opacity:0,transform:'translateX(28px)'},{opacity:1,transform:'translateX(0)'}],
      {duration:matchMedia('(prefers-reduced-motion:reduce)').matches?0:240,
        easing:'cubic-bezier(.22,.7,.28,1)',direction:reverse?'reverse':'normal'}).finished;
  }
  async function leave(reload=false){
    if(leaving||!canLeave())return;
    leaving=true;
    const request=epoch;
    await motion(true);
    if(request!==epoch)return;
    clear();
    account();
    if(reload)document.querySelector('.settings-link')?.click();
    else document.querySelector('.settings-link')?.focus({preventScroll:true});
  }
  async function open(){
    const request=++epoch;
    let snapshot;
    try {snapshot=await rpc({action:'read'})}
    catch(e){
      if(!['PGRST202','42883'].includes(e.code))throw e;
    }
    if(!active()||request!==epoch)return;
    if(!snapshot?.live?.sections){
      feedback.textContent=tr('Instalá la actualización 1.97.1 de Configuración en Supabase.',
        'Install the 1.97.1 settings update in Supabase.');
      return;
    }
    host=element('dialog','','settings-host');
    host.setAttribute('aria-label',tr('Configuración','Settings'));
    const shell=element('div');
    const root=shell.attachShadow({mode:'open'});
    const css=element('style',__SETTINGS_PAPER__+styles.replaceAll('body','.settings-body')+`
      .settings-body{height:100vh;height:100dvh;overflow:auto;overflow-x:clip;overscroll-behavior:contain;scroll-padding:96px 0 132px}
      .status:after{content:none!important}
      .warning-save{color:var(--wine);margin:0 0 16px}
      .top .brand b{display:block;max-width:17ch;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    `);
    const shellBody=element('div','','settings-body');
    shellBody.innerHTML='<header></header><main></main><footer></footer><dialog aria-labelledby="dialog-title"></dialog><div id="toast" role="status"></div>';
    root.append(css,shellBody);
    host.append(shell);
    document.body.append(host);
    editor=mountSettings(root,icons,campus,{
      summary,initial:{...snapshot,lang:tr('es','en')},changed,leave:()=>leave(),reload:()=>leave(true),
      language:lang=>{if(tr('es','en')!==lang) byId('langBtn').click()},
      async write(action,state,doc){
        try{
          const next=await rpc({action,expected:state.revision,contact_expected:state.contactRevision,
            doc:action==='discard'?null:doc});
          if(request===epoch && action==='publish') published(next.live);
          return next;
        }catch(e){
          if(request===epoch&&(e.code==='42501'||e.status===401))denied();
          throw e;
        }
      }
    });
    host.oncancel=e=>{e.preventDefault();editor?.back()};
    host.showModal();
    motion(false);
  }
  return {open,clear};
}
