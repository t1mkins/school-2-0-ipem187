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

// Supabase owns session serialization and token rotation. Keep pending invitations
// and temporary logins in this tab until password setup and role checks succeed.
export function staffSession(projectUrl) {
  const key='ipem187-'+new URL(projectUrl).hostname+'-auth-v1';
  const memory=new Map();
  let disk=null;
  let saved=false;
  if (window.isSecureContext && ['https:','http:'].includes(location.protocol)) {
    try {
      const store=window.localStorage;
      saved=store.getItem(key)!==null;
      disk=store;
    } catch { /* Browser policy may disable storage. */ }
  }
  function forget() {
    memory.clear();
    if (saved) {
      try { disk.removeItem(key); } catch { disk=null; }
      saved=false;
    }
  }
  function save(value) {
    try {
      disk.setItem(key,value);
      memory.delete(key);
      saved=true;
      return true;
    } catch {
      // No space, or the user disabled storage during this visit.
      forget();
      disk=null;
      memory.set(key,value);
      return false;
    }
  }
  const storage={
    getItem(name) {
      if (name===key && saved) {
        try { return disk.getItem(key); } catch { return null; }
      }
      return memory.get(name)??null;
    },
    setItem(name,value) {
      if (name===key && saved) save(value);
      else memory.set(name,value);
    },
    removeItem(name) {
      if (name===key) forget();
      else memory.delete(name);
    }
  };
  return {
    auth:{storageKey:key,storage,persistSession:true,autoRefreshToken:true,detectSessionInUrl:false},
    get available(){return !!disk},
    get remembered(){return saved},
    get present(){return !!storage.getItem(key)},
    remember() {
      const value=memory.get(key);
      return saved || !!(disk && value && save(value));
    },
    useTabOnly() {
      if (!saved) return true;
      // Preserve the current login in memory. Other tabs see the removal
      // through the storage event and stop using this shared session.
      try {
        const value=disk.getItem(key);
        if (!value) return false;
        disk.removeItem(key);
        memory.set(key,value);
        saved=false;
        return true;
      } catch { return false; }
    },
    forget,
    onExternalLogout(clear) {
      window.addEventListener('storage',event=>{
        if (!saved || (event.key!==key && event.key!==null)) return;
        // A refresh updates the same account. Logout or replacement must
        // invalidate this tab without deleting a different person's session.
        if (event.newValue && event.oldValue) {
          try {
            if (JSON.parse(event.newValue).user.id===JSON.parse(event.oldValue).user.id) return;
          } catch { /* Invalidate unreadable state. */ }
        }
        saved=false;
        memory.clear();
        clear();
      });
    }
  };
}
