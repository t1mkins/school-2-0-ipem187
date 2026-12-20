// Only the SDK's one-time PKCE verifier crosses tabs. Recovery sessions never
// enter the portal's normal auth storage or grant access to the staff desk.
export function recoveryCallback() {
  const url=new URL(location.href);
  const query=url.searchParams;
  const fragment=new URLSearchParams(url.hash.slice(1));
  const codes=query.getAll('code');
  const invalid=[query,fragment].some(params=>['error','error_code','access_token','refresh_token']
    .some(key=>params.has(key)));
  if (!invalid && !codes.length) return null;
  try { history.replaceState(null,'',url.pathname); }
  catch { return {code:null}; }
  return {code:!invalid && codes.length===1 && /^[a-zA-Z0-9_-]{12,512}$/.test(codes[0])?codes[0]:null};
}

export function accountSecurity({projectUrl,client,main,device,tr,element,icon,tool,button,screen,
  field,submit,feedback,signIn,account,endSession,backTo}) {
  const address=location.origin+location.pathname;
  const supported=location.protocol==='https:' && window.isSecureContext && !!window.crypto?.subtle;
  const storageKey='ipem187-'+new URL(projectUrl).hostname+'-recovery';
  let recovering=null;
  let verifying=null;
  let activeRecovery=false;
  const loginLabel=()=>tr('Volver al ingreso','Back to sign-in');
  const forgotLabel=()=>tr('¿Olvidaste tu contraseña?','Forgot your password?');
  const changeLabel=()=>tr('Cambiar contraseña','Change password');
  const invalidLink=()=>tr('El enlace venció, ya se usó o se abrió en otro navegador. Pedí uno nuevo y abrilo en este navegador.',
    'This link expired, was already used or was opened in another browser. Request a new link and use this browser.');
  const unavailable=()=>!supported?
    tr('Para recuperar tu contraseña, abrí el sitio publicado por HTTPS en el navegador.',
       'To reset your password, open the published HTTPS site in your browser.'):
    tr('Permití que este sitio guarde datos en el navegador y volvé a intentarlo.',
       'Allow this site to store browser data and try again.');
  const idle=()=>tr('No se pudo conectar. Revisá tu conexión e intentá de nuevo.',
    'Could not connect. Check your connection and try again.');
  function recoveryClient() {
    if (recovering) return recovering;
    const memory=new Map();
    const verifier=storageKey+'-code-verifier';
    const storage={
      getItem(key) {
        if (key!==verifier) return memory.get(key)??null;
        const saved=JSON.parse(localStorage.getItem(key));
        if (saved?.expires>Date.now()) return saved.value;
        localStorage.removeItem(key);
        return null;
      },
      setItem(key,value) {
        if (key===verifier) localStorage.setItem(key,JSON.stringify({value,expires:Date.now()+86400000}));
        else memory.set(key,value);
      },
      removeItem(key) {
        if (key===verifier) localStorage.removeItem(key);
        else memory.delete(key);
      }
    };
    recovering=client({storageKey,storage,flowType:'pkce',persistSession:true,
      detectSessionInUrl:false,autoRefreshToken:false});
    return recovering;
  }
  async function release() {
    if (!activeRecovery) return;
    activeRecovery=false;
    await recovering.auth.signOut({scope:'local'}).catch(()=>{});
  }
  function reveal(input) {
    const label=input.parentNode;
    const wrap=element('div','','secret-field');
    label.before(wrap);
    const toggle=element('button','','secret-toggle');
    toggle.type='button';
    toggle.setAttribute('aria-pressed','false');
    input.id='staff-'+input.name;
    toggle.setAttribute('aria-controls',input.id);
    const show=visible=>{
      input.type=visible?'text':'password';
      toggle.replaceChildren(icon(visible?'eyeOff':'eye'));
      toggle.setAttribute('aria-pressed',String(visible));
      toggle.setAttribute('aria-label',(visible?tr('Ocultar contraseña','Hide password'):tr('Mostrar contraseña','Show password'))+
        ' · '+label.textContent);
    };
    toggle.onclick=()=>show(input.type==='password');
    show(false);
    wrap.append(label,toggle);
  }
  function passwordPair(form) {
    const pass=field(form,'password',tr('Nueva contraseña','New password'),'password');
    const meter=element('div','','password-quality');
    const note=element('small');
    note.id='password-quality';
    note.setAttribute('role','status');
    pass.setAttribute('aria-describedby',note.id);
    meter.append(element('i'),note);
    form.append(meter);
    const repeat=field(form,'repeat',tr('Repetí la contraseña','Repeat password'),'password');
    for (const node of [pass,repeat]) {
      node.minLength=12;
      node.autocomplete='new-password';
      reveal(node);
    }
    function rate() {
      const value=pass.value.trim();
      const simple=/^(.)\1+$|^(?:1234567890|qwerty|password|contraseña|ipem187|abcdefghij)[0-9!@.]*$/iu.test(value)
        || new Set(value.toLowerCase()).size<5;
      const level=!value?0:value.length<12 || simple?1:value.length<16?2:3;
      meter.dataset.level=level;
      note.textContent=[
        tr('Usá al menos 12 caracteres. Una frase larga es más fácil de recordar.',
           'Use at least 12 characters. A long phrase is easier to remember.'),
        value.length<12?tr('Muy corta · Mínimo 12 caracteres.','Too short · Use at least 12 characters.'):
          tr('Muy predecible · Elegí una frase diferente.','Too predictable · Try a different phrase.'),
        tr('Aceptable · Podés mejorarla con más palabras.','Fair · Add more words to improve it.'),
        tr('Buena longitud · Usá una frase única.','Good length · Use a unique phrase.')
      ][level];
      return level;
    }
    rate();
    pass.oninput=rate;
    return ()=>{
      if (rate()<2) {feedback.textContent=note.textContent;return null}
      if (pass.value!==repeat.value) {
        feedback.textContent=tr('Las contraseñas no coinciden.','Passwords do not match.');
        return null;
      }
      return pass.value;
    };
  }
  function failure(error) {
    if (error?.status===429) return tr('Demasiados intentos. Esperá unos minutos y volvé a intentar.',
      'Too many attempts. Wait a few minutes and try again.');
    if (error?.code==='same_password') return tr('Elegí una contraseña distinta de la actual.','Choose a different password.');
    if (error?.code==='weak_password') return tr('La contraseña no cumple los requisitos de seguridad. Probá con otra.',
      'The password does not meet security requirements. Try another one.');
    return idle();
  }
  function forgot(value='') {
    const back=button(loginLabel(),()=>signIn());
    const heading=tr('Recuperar contraseña','Reset password');
    if (!supported || !device.available) {
      screen(heading,element('p',unavailable()),back);
    } else {
      const form=element('form');
      const email=field(form,'email',tr('Correo de tu cuenta','Account email'),'email',value);
      email.autocomplete='email';
      submit(form,tr('Enviar enlace','Send reset link'),async()=>{
        let error;
        try {
          ({error}=await recoveryClient().auth.resetPasswordForEmail(email.value.trim(),{redirectTo:address}));
        } catch {
          feedback.textContent=unavailable();
          return;
        }
        if (error && !['user_not_found','email_not_found'].includes(error.code)) {
          feedback.textContent=failure(error);
          return;
        }
        screen(tr('Revisá tu correo','Check your email'),element('p',tr(
          'Si la cuenta existe, recibirás un enlace de un solo uso. Abrilo en este navegador. Revisá también el correo no deseado.',
          'If the account exists, you will receive a single-use link. Open it in this browser. Also check your spam folder.')),
          button(loginLabel(),()=>signIn(),'btn primary return-login'));
        backTo(()=>signIn());
      },back);
      screen(heading,element('p',tr('Abrí el enlace en este mismo navegador y dispositivo.',
        'Open the link on this device in the same browser.')),form);
    }
    backTo(()=>signIn());
  }
  async function receive(callback) {
    screen(tr('Verificando enlace','Checking link'),element('p',tr('Un momento…','One moment…')));
    const failed=async(msg)=>{
      await release();
      screen(tr('Recuperar contraseña','Reset password'),element('p',msg),
        button(tr('Solicitar otro enlace','Request another link'),()=>forgot(),'btn primary return-login'));
    };
    if (!supported || !device.available) return failed(unavailable());
    if (!callback.code) return failed(invalidLink());
    const recovery=recoveryClient();
    let user;
    try {
      const {data,error}=await recovery.auth.exchangeCodeForSession(callback.code);
      callback.code=null;
      activeRecovery=!!data?.session;
      if (error || !activeRecovery || data.redirectType!=='recovery' || !data.user?.email) return failed(invalidLink());
      user=data.user;
      const role=await recovery.rpc('my_staff_role');
      if (role.error || !['admin','editor'].includes(role.data)) return failed(tr(
        'No se pudo verificar el acceso del personal. Consultá con la administración.',
        'Could not verify staff access. Contact the school administrator.'));
    } catch {return failed(invalidLink())}
    const form=element('form');
    const email=field(form,'email',tr('Cuenta','Account'),'email',user.email);
    email.readOnly=true;
    email.autocomplete='username';
    const read=passwordPair(form);
    submit(form,tr('Guardar contraseña','Save password'),async()=>{
      const password=read();
      if (!password || !activeRecovery) return;
      const {error}=await recovery.auth.updateUser({password});
      if (error) {
        if ([401,403].includes(error.status) || error.code==='session_not_found') return failed(invalidLink());
        feedback.textContent=failure(error);
        return;
      }
      await release();
      const session=(await main.auth.getSession()).data?.session;
      if (session?.user.id===user.id) await endSession();
      if (!device.remembered) {
        signIn();
        feedback.textContent=tr('Contraseña actualizada. Ingresá con tu nueva contraseña.',
          'Password updated. Sign in with your new password.');
      } else {
        screen(tr('Contraseña actualizada','Password updated'),
          element('p',tr('Se conservó la otra cuenta de este navegador.','The other account in this browser was preserved.')));
      }
    });
    screen(tr('Nueva contraseña','New password'),form);
  }
  function change(email) {
    const form=element('form','','change-password');
    const current=field(form,'current',tr('Contraseña actual','Current password'),'password');
    current.autocomplete='current-password';
    reveal(current);
    const read=passwordPair(form);
    submit(form,tr('Guardar contraseña','Save password'),async()=>{
      const password=read();
      if (!password) return;
      if (password===current.value) {feedback.textContent=failure({code:'same_password'});return}
      const session=(await main.auth.getSession()).data?.session;
      if (!session || session.user.email!==email) return endSession();
      // Verify the old password even on projects where updateUser alone does
      // not require it. Never replace the main session during verification.
      verifying??=client({storageKey:storageKey+'-check',persistSession:false,
        detectSessionInUrl:false,autoRefreshToken:false});
      const {data,error}=await verifying.auth.signInWithPassword({email,password:current.value});
      if (error) {
        current.value='';
        feedback.textContent=error.code==='invalid_credentials'?
          tr('Revisá tu contraseña actual.','Check your current password.'):failure(error);
        return;
      }
      try {
        if (data.user?.id!==session.user.id) {feedback.textContent=idle();return}
        const update=await verifying.auth.updateUser({password,current_password:current.value});
        if (update.error) {feedback.textContent=failure(update.error);return}
      } finally {
        await verifying.auth.signOut({scope:'local'}).catch(()=>{});
      }
      await endSession();
      feedback.textContent=tr('Contraseña actualizada. Volvé a ingresar.','Password updated. Sign in again.');
    },button(tr('Cancelar','Cancel'),account));
    screen(changeLabel(),element('p',tr('Después del cambio tendrás que volver a ingresar.',
      'You will need to sign in again after the change.')),form);
    backTo(account);
  }
  function settings(email,admin) {
    const group=element('div','','security-settings');
    group.append(element('h3',tr('Seguridad','Security')),
      tool('lock',changeLabel(),()=>change(email),'change-link'),
      tool('logout',tr('Cerrar otras sesiones','Sign out other sessions'),async()=>{
        if (!confirm(tr('¿Cerrar las otras sesiones de tu cuenta? Esta sesión seguirá abierta.',
          'Sign out other sessions for your account? This session will stay open.'))) return;
        const {error}=await main.auth.signOut({scope:'others'});
        feedback.textContent=error?failure(error):tr(
          'Se revocó la renovación de las otras sesiones. El acceso puede durar hasta que venza el token actual.',
          'Other sessions can no longer refresh. Access may continue until their current tokens expire.');
      },'other-sessions'));
    if (admin && supported) {
      const details=element('details','','reset-address');
      const url=element('input');
      url.readOnly=true;
      url.value=address;
      url.setAttribute('aria-label',tr('URL de redirección','Redirect URL'));
      url.onclick=()=>url.select();
      details.append(element('summary',tr('Configurar recuperación','Recovery settings')),
        element('small',tr('En Supabase, agregá esta dirección a Authentication → URL Configuration → Redirect URLs.',
          'In Supabase, add this address to Authentication → URL Configuration → Redirect URLs.')),url);
      group.append(details);
    }
    return group;
  }
  return {receive,release,settings,reveal,passwordPair,forgot,forgotLabel};
}
