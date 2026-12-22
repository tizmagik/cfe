import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { publishedQA, scopedDB, previewNamespace, namespace } from '../preview.js';
import { previewStatements, managePreview } from './preview-data.mjs';
test('proxy sends only public GET requests without credentials, refuses writes and redirects', async()=>{
  const response=await publishedQA(new Request('https://pr-7.christforeveryone.org/api/qa/topics?x=1',{headers:{Cookie:'private',Authorization:'Bearer private'}}),async (url,init)=>{
    assert.equal(url.href,'https://www.christforeveryone.org/api/qa/topics?x=1');
    assert.deepEqual(init.headers,{Accept:'application/json'}); assert.equal(init.redirect,'error');
    return Response.json({topics:[]},{headers:{'Set-Cookie':'secret'}});
  });
  assert.equal(response.status,200);assert.equal(response.headers.get('Set-Cookie'),null);
  for(const [path,method,status] of [['/api/qa/topics','POST',405],['/api/flyers','GET',404]]) assert.equal((await publishedQA(new Request('https://pr-7.christforeveryone.org'+path,{method}),()=>assert.fail('unexpected fetch'))).status,status);
});
test('namespaces cannot affect other PRs or live data, seed is repeatable and cleanup precise',()=>{
  const db=new DatabaseSync(':memory:');
  const exec=(stmts)=>stmts.forEach(s=>db.prepare(s.sql).run(...(s.params??[])));
  exec(previewStatements('7'));exec(previewStatements('8'));
  db.exec('CREATE TABLE event_flyers (id TEXT); INSERT INTO event_flyers VALUES (\'real\')');
  const scoped=scopedDB(db,namespace('7'));
  scoped.prepare('DELETE FROM event_flyers').run();
  exec(previewStatements('7'));
  assert.equal(scoped.prepare('SELECT count(*) AS n FROM event_flyers').get().n,0);
  assert.equal(db.prepare('SELECT count(*) AS n FROM cfe_pr_8_event_flyers').get().n,3);
  exec(previewStatements('7',true));
  assert.equal(db.prepare('SELECT count(*) AS n FROM event_flyers').get().n,1);
  assert.equal(db.prepare('SELECT count(*) AS n FROM cfe_pr_8_event_flyers').get().n,3);
  assert.throws(()=>previewStatements('../prod',true));
  assert.equal(previewNamespace(new Request('https://pr-8.christforeveryone.org'),{QA_ENVIRONMENT:'preview',PR_NAMESPACE:'cfe_pr_7_'}),null);
  db.close();
});

test('shared D1 API uses the verified mock DB and documented batch envelope',async()=>{
  let calls=0;
  await managePreview({pr:'7',account:'a'.repeat(32),token:'fake',cleanup:true,fetchApi:async(url,init)=>{
    calls++;
    assert.ok(url.includes('afbe452b-f733-43e4-838b-2da3c9f6d879'));
    if(calls===1)return Response.json({success:true,result:{name:'preview-shared',uuid:'afbe452b-f733-43e4-838b-2da3c9f6d879'}});
    const {batch}=JSON.parse(init.body);
    assert.equal(batch.length,3);
    assert.ok(batch.every(s=>s.sql.includes('cfe_pr_7_')));
    return Response.json({success:true,result:batch.map(()=>({success:true}))});
  }});
  assert.equal(calls,2);
});
