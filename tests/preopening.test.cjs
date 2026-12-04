const {test}=require('node:test');const assert=require('node:assert/strict');const fs=require('node:fs');const vm=require('node:vm');const ts=require('typescript');
class MemberError extends Error{constructor(message,status=500){super(message);this.status=status}}
function load(path,imports){const exports={};vm.runInNewContext(ts.transpileModule(fs.readFileSync(path,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText,{exports,require:key=>{if(!(key in imports))throw Error(key);return imports[key]},Date});return exports;}
const validation=load('lib/member/preopening.ts',{'./server':{MemberError}});
const details={first_name:' Test ',last_name:' Member ',preferred_plan:'Gecko',vehicle_make:'',vehicle_model:'',vehicle_color:'',license_plate:' ab 123 ',acknowledgement:true};
function setup({denied=false,open=true,row=null,dbError=false}={}) {
 let saved,readId,table;
 const db={from:name=>{
  table=name;assert.equal(name,'braxy_preopening_profiles');
  return {
   select:()=>({eq:(key,id)=>{assert.equal(key,'auth_user_id');readId=id;return{maybeSingle:async()=>({data:row,error:dbError?{}:null})}}}),
   upsert:async data=>{saved=data;return{error:dbError?{}:null}}
  };
 }};
 const route=load('app/api/preopening/route.ts',{
  'next/server':{NextResponse:{json:(body,options)=>({body,status:options.status||200,headers:options.headers})}},
  '@/lib/member/server':{MemberError,authenticatedUser:async()=>{if(denied)throw new MemberError('Unauthorized',401);return{db,user:{id:'verified-user'},email:'verified@example.com'}}},
  '@/lib/member/launch':{preopening:()=>open},'@/lib/member/preopening':validation
 });
 return{route,get saved(){return saved},get readId(){return readId},get table(){return table}};
}
const request=body=>new Request('https://example.com/api/preopening',{method:'POST',body:JSON.stringify(body)});
test('free registration rejects unverified requests before any database read or write',async()=>{const s=setup({denied:true});assert.equal((await s.route.GET(request({}))).status,401);assert.equal((await s.route.POST(request(details))).status,401);assert.equal(s.table,undefined)});
test('each preferred tier is saved exactly, using verified identity and a strict field allowlist',async()=>{for(const preferred_plan of ['Gecko','Iguana','Dragon']){const s=setup();assert.equal((await s.route.POST(request({...details,preferred_plan,auth_user_id:'victim',email:'victim@example.com',membership_status:'active',rewards_points:500,stripe_subscription_id:'sub_fake'}))).status,200);assert.equal(s.saved.preferred_plan,preferred_plan);assert.equal(s.saved.auth_user_id,'verified-user');assert.equal(s.saved.email,'verified@example.com');assert.equal(s.saved.license_plate,'AB123');assert.equal(s.saved.first_name,'Test');for(const forbidden of ['membership_status','rewards_points','stripe_subscription_id'])assert.equal(s.saved[forbidden],undefined)}});
test('vehicle is optional, but names, tier and free-registration acknowledgement are validated',async()=>{assert.equal((await setup().route.POST(request({...details,license_plate:''}))).status,200);for(const change of [{first_name:''},{preferred_plan:'Plus'},{license_plate:'!@'},{acknowledgement:false},{first_name:'x'.repeat(51)}]){const s=setup();assert.equal((await s.route.POST(request({...details,...change}))).status,400);assert.equal(s.saved,undefined)}});
test('profile read is bound to verified user and never grants billing, points, visits, or admission',async()=>{const s=setup({row:{auth_user_id:'verified-user',first_name:'Test',preferred_plan:'Dragon'}});const result=await s.route.GET(request({auth_user_id:'victim'}));assert.equal(s.readId,'verified-user');assert.equal(result.body.member.membership_status,'preopening');assert.equal(result.body.member.billingAvailable,false);assert.equal(result.body.member.rewards_points,0);assert.equal(result.body.member.lifetime_washes,0);assert.equal(result.body.visits.length,0);assert.equal(result.headers['Cache-Control'],'private, no-store')});
test('closed registration and database failures do not report successful enrollment',async()=>{const closed=setup({open:false});assert.equal((await closed.route.POST(request(details))).status,409);assert.equal(closed.saved,undefined);const failure=setup({dbError:true});assert.equal((await failure.route.POST(request(details))).status,503);assert.equal((await failure.route.GET(request({}))).status,503)});

test('pre-opening registration list requires administrator verification', async () => {
 let accessed=false;
 const route=load('app/api/admin/preopening/route.ts',{
  'next/server':{NextResponse:{json:(body,options)=>({body,status:options.status||200})}},
  '@/lib/member/server':{MemberError,authenticatedAdmin:async()=>{throw new MemberError('Forbidden',403)}}
 });
 assert.equal((await route.GET(new Request('https://example.com/api/admin/preopening'))).status,403);
});

test('account deletion permits staff self-deletion, requires verified ownership, and protects linked memberships', async () => {
  const calls = [];
  let denied = false;
  let email = 'customer@example.com';
  let members = [];
  let revokeFails = false;
  const db = {
    from: table => {
      assert.equal(table, 'members');
      return { select: () => ({ eq: (field, value) => {
        assert.equal(field, 'email');
        assert.equal(value, email);
        return { limit: async () => ({ data: members, error: null }) };
      } }) };
    },
    auth: { admin: {
      signOut: async (token, scope) => {
        calls.push(['revoke', token, scope]);
        return { error: revokeFails ? new Error('Failed to revoke') : null };
      },
      deleteUser: async id => { calls.push(['delete', id]); return { error: null }; },
    } },
  };
  const route = load('app/api/account/delete/route.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options.status || 200 }) } },
    '@/lib/member/server': {
      ADMIN_EMAILS: ['staff@example.com'],
      MemberError,
      authenticatedUser: async () => {
        if (denied) throw new MemberError('Unauthorized', 401);
        return { db, user: { id: 'verified-user' }, email };
      },
    },
    '@/lib/member/launch': { preopening: () => true },
  });
  const remove = (confirm = 'DELETE') => route.POST(new Request('https://example.com/api/account/delete', {
    method: 'POST',
    headers: { Authorization: 'Bearer demo-token' },
    body: JSON.stringify({ confirm, userId: 'another-user' }),
  }));
  denied = true;
  assert.equal((await remove()).status, 401);
  denied = false;
  assert.equal((await remove('')).status, 400);
  email = 'staff@example.com';
  assert.equal((await remove()).status, 200);
  assert.deepEqual(calls.splice(0), [['revoke', 'demo-token', 'global'], ['delete', 'verified-user']]);
  email = 'customer@example.com';
  members = [{ id: 'existing-membership' }];
  assert.equal((await remove()).status, 409);
  assert.deepEqual(calls, []);
  members = [];
  revokeFails = true;
  assert.equal((await remove()).status, 503);
  assert.deepEqual(calls.splice(0), [['revoke', 'demo-token', 'global']]);
  revokeFails = false;
  assert.equal((await remove()).status, 200);
  assert.deepEqual(calls, [['revoke', 'demo-token', 'global'], ['delete', 'verified-user']]);
});

test('opening email preference requires verified ownership, explicit consent, and a saved profile', async () => {
  let denied = true;
  let row = { opening_updates: false };
  let dbError = false;
  let saved;
  let owner;
  const query = {
    eq: (column, id) => {
      assert.equal(column, 'auth_user_id');
      owner = id;
      return query;
    },
    select: () => query,
    maybeSingle: async () => ({ data: row, error: dbError ? {} : null }),
    update: changes => { saved = changes; return query; },
  };
  const route = load('app/api/account/preferences/route.ts', {
    'next/server': { NextResponse: { json: (body, options) => ({ body, status: options.status || 200 }) } },
    '@/lib/member/server': {
      MemberError,
      authenticatedUser: async () => {
        if (denied) throw new MemberError('Unauthorized', 401);
        return { db: { from: name => {
          assert.equal(name, 'braxy_preopening_profiles');
          return query;
        } }, user: { id: 'verified-user' } };
      },
    },
  });
  assert.equal((await route.GET(request({}))).status, 401);
  assert.equal((await route.POST(request({ emailUpdates: true }))).status, 401);
  assert.equal(saved, undefined);
  denied = false;
  for (const emailUpdates of [undefined, 'true', 1, null]) {
    assert.equal((await route.POST(request({ emailUpdates }))).status, 400);
  }
  assert.equal(saved, undefined);
  const current = await route.GET(request({ auth_user_id: 'victim' }));
  assert.equal(current.body.emailUpdates, false);
  assert.equal(owner, 'verified-user');
  for (const emailUpdates of [true, false]) {
    row = { opening_updates: emailUpdates };
    const result = await route.POST(request({ emailUpdates, auth_user_id: 'victim', rewards_points: 500 }));
    assert.equal(result.status, 200);
    assert.equal(result.body.emailUpdates, emailUpdates);
    assert.equal(owner, 'verified-user');
    assert.equal(saved.opening_updates, emailUpdates);
    assert.ok(Number.isFinite(Date.parse(saved.opening_updates_changed_at)));
    assert.deepEqual(Object.keys(saved).sort(), ['opening_updates', 'opening_updates_changed_at']);
  }
  row = null;
  assert.equal((await route.POST(request({ emailUpdates: true }))).status, 409);
  dbError = true;
  assert.equal((await route.GET(request({}))).status, 503);
  assert.equal((await route.POST(request({ emailUpdates: true }))).status, 503);
});

test('older profile saves leave opening email preferences untouched', async () => {
  const s = setup();
  await s.route.POST(request({ ...details, opening_updates: true, opening_updates_changed_at: 'fake' }));
  assert.equal(s.saved.opening_updates, undefined);
  assert.equal(s.saved.opening_updates_changed_at, undefined);
});

test('opening preferences default off and survive legacy profile updates in PostgreSQL', async () => {
  const { PGlite } = require('@electric-sql/pglite');
  const db = new PGlite();
  try {
    await db.exec(`
      create role anon;
      create role authenticated;
      create role service_role bypassrls;
      create schema auth;
      create table auth.users(id uuid primary key);
      insert into auth.users values ('00000000-0000-0000-0000-000000000001');
    `);
    await db.exec(fs.readFileSync('supabase/migrations/20261104224000_preopening_profiles.sql', 'utf8'));
    await db.exec(fs.readFileSync('supabase/migrations/20261202181953_opening_update_preferences.sql', 'utf8'));
    await db.exec(`insert into public.braxy_preopening_profiles
      (auth_user_id,email,first_name,last_name,preferred_plan)
      values ('00000000-0000-0000-0000-000000000001','test@example.com','Test','Member','Gecko')`);
    const read = async () => (await db.query('select opening_updates, opening_updates_changed_at from braxy_preopening_profiles')).rows[0];
    assert.equal((await read()).opening_updates, false);
    assert.equal((await read()).opening_updates_changed_at, null);
    await db.exec('update braxy_preopening_profiles set opening_updates = true, opening_updates_changed_at = now()');
    await db.exec("update braxy_preopening_profiles set preferred_plan = 'Dragon'");
    assert.equal((await read()).opening_updates, true);
    await db.exec('set role authenticated');
    await assert.rejects(db.query('select * from braxy_preopening_profiles'), /permission denied/);
    await db.exec('reset role');
    await db.exec('delete from auth.users');
    assert.equal((await db.query('select count(*)::int as count from braxy_preopening_profiles')).rows[0].count, 0);
  } finally { await db.close(); }
});
