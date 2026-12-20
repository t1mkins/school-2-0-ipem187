// Exercise the dashboard-ready TypeScript without network, project keys or real mail.
import assert from 'node:assert/strict';
const url='https://project.example.org';
const env={
  SUPABASE_URL:url,
  SUPABASE_ANON_KEY:'public-fixture',
  SUPABASE_SERVICE_ROLE_KEY:'privileged-fixture'
};
let handle;
globalThis.Deno={env:{get:key=>env[key]},serve:fn=>{handle=fn}};
const calls=[];
let mode='ok';
const email='staff+school@example.org';
const token='Bearer session-fixture';
const valid={email,role:'editor'};
const response=(body,status=200)=>Response.json(body,{status});
const failures=[];
globalThis.fetch=async(input,init)=>{
  try {
    const target=new URL(input);
    assert.equal(target.origin,url);
    assert.equal(init.redirect,'error');
    const path=target.pathname;
    calls.push(path);
    const data=init.body && JSON.parse(init.body);
    const headers=new Headers(init.headers);
    if(path==='/auth/v1/invite'){
      assert.deepEqual(data,{email});
      assert.equal(headers.get('apikey'),'privileged-fixture');
      assert.equal(headers.get('authorization'),'Bearer privileged-fixture');
      if(mode==='rate') return response({},429);
      if(mode==='smtp') return response({error_code:'email_address_not_authorized'},422);
      if(mode==='duplicate') return response({error_code:'email_exists'},422);
      if(mode==='unknown') throw new Error('Ambiguous Auth response');
      const invited={id:'two',email,invited_at:'now',internal:'hidden'};
      if(mode==='confirmed') invited.email_confirmed_at='earlier';
      if(mode==='mismatch') invited.email='different@example.org';
      return response(mode==='nested'?{user:invited}:invited);
    }
    assert.equal(headers.get('apikey'),'public-fixture');
    assert.equal(headers.get('authorization'),token);
    if (path==='/auth/v1/user'){
      if (mode==='expired') return response({message:'private'},401);
      return response({id:'one',email:'admin@example.org',email_confirmed_at:mode==='unconfirmed'?null:'now'});
    }
    if(path==='/rest/v1/rpc/my_staff_role') return response(mode==='editor'?'editor':mode==='revoked'?null:'admin');
    if(path==='/rest/v1/rpc/list_staff_accounts'){
      assert.equal(target.searchParams.get('email'),'eq.'+email);
      return mode==='denied'?response({},403):response(mode==='existing'?[{email}]:[]);
    }
    assert.equal(path,'/rest/v1/rpc/change_staff_role');
    assert.deepEqual(data,{account_id:'two',expected_email:email,expected_role:null,new_role:mode==='nested'?'admin':'editor'});
    if(mode==='timeout') throw new Error('Uncertain write');
    if(mode==='stale') return response({code:'P0001'},400);
    return new Response(null,{status:204});
  } catch(error) {
    if (!['Ambiguous Auth response','Uncertain write'].includes(error.message)) failures.push(error);
    throw error;
  }
};
await import('../supabase/functions/invite-staff/index.ts');
async function send(data=valid,authorization=token,method='POST') {
  return handle(new Request(url+'/functions/v1/invite-staff',{
    method,headers:{authorization,'content-type':'application/json'},
    body:method==='POST'?JSON.stringify(data):undefined
  }));
}
const preflight=await send(null,'','OPTIONS');
assert.equal(preflight.status,204);
assert.equal(preflight.headers.get('access-control-allow-origin'),'*');
assert.equal((await send(null,token,'GET')).status,405);
assert.equal((await send(valid,'')).status,401);
for(const data of [null,{email,role:'owner'},{...valid,redirectTo:'https://untrusted.invalid'},
  {...valid,account_id:'two'}, {email:'a@example.org,b@example.org',role:'admin'},
  {email:'a@example.org\r\nTo: b@example.org',role:'admin'}]) {
  assert.equal((await send(data)).status,400);
}
assert.deepEqual(calls,[]);
for (const [test,http,status] of [
  ['expired',401,'unauthorized'],['unconfirmed',403,'forbidden'],['editor',403,'forbidden'],
  ['revoked',403,'forbidden'],['denied',403,'forbidden'],['existing',409,'exists'],
  ['self',409,'exists'],['rate',429,'limited'],['smtp',422,'smtp'],['duplicate',409,'exists'],
  ['unknown',502,'unknown'],['stale',202,'role_pending'],['timeout',202,'role_pending'],
  ['mismatch',202,'role_pending'],['confirmed',202,'role_pending'],['ok',200,'sent'],['nested',200,'sent']
]){
  mode=test;
  calls.length=0;
  const out=await send({email:test==='self'?'admin@example.org':email.toUpperCase(),role:test==='nested'?'admin':'editor'});
  assert.deepEqual(failures,[]);
  assert.equal(out.status,http,test);
  assert.deepEqual(await out.json(),{status},test);
  const sent=['rate','smtp','duplicate','unknown','stale','timeout','mismatch','confirmed','ok','nested'].includes(test);
  assert.equal(calls.filter(p=>p.endsWith('/invite')).length,sent?1:0,test);
  assert.equal(calls.includes('/rest/v1/rpc/change_staff_role'),['stale','timeout','ok','nested'].includes(test),test);
}
mode='ok';
calls.length=0;
const pair=await Promise.all([send(),send()]);
assert.deepEqual(pair.map(res=>res.status).sort(),[200,409]);
assert.equal(calls.filter(path=>path==='/auth/v1/invite').length,1);
delete env.SUPABASE_SERVICE_ROLE_KEY;
assert.equal((await send()).status,503);
assert.deepEqual(failures,[]);
console.log('PASS verified staff invitations, role isolation, duplicate checks, partial delivery and mail errors');
