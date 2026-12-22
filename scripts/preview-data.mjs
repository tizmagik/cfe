import { pathToFileURL } from 'node:url';
import { namespace } from '../preview.js';
import { SHARED_DB } from './preview-config.mjs';

const fixtures = [
  ['00000000-0000-4000-8000-000000000001','Community Bible Study','January 9 · 7 PM · All welcome','',1,'#153b43','Scripture & fellowship'],
  ['00000000-0000-4000-8000-000000000002','Winter Service Day','January 23 · 10 AM–1 PM','https://example.org/volunteer',0,'#8b492a','Serve our neighbors'],
  ['00000000-0000-4000-8000-000000000003','Young Adult Fellowship','February 6 · 6:30 PM','',0,'#4a3962','Conversation & community'],
];
export function previewStatements(pr,cleanup=false) {
  const prefix=namespace(pr), flyers=prefix+'event_flyers', sessions=prefix+'flyer_sessions', marker=prefix+'seed_state';
  const drops=[{sql:`DROP TABLE IF EXISTS "${flyers}"`},{sql:`DROP TABLE IF EXISTS "${sessions}"`},{sql:`DROP TABLE IF EXISTS "${marker}"`}];
  if(cleanup) return drops;
  return [
    {sql:`CREATE TABLE IF NOT EXISTS "${flyers}" (sequence INTEGER PRIMARY KEY,id TEXT UNIQUE NOT NULL,title TEXT NOT NULL,details TEXT NOT NULL,signupUrl TEXT NOT NULL,pinned INTEGER NOT NULL DEFAULT 0,mime TEXT NOT NULL,image TEXT NOT NULL)`},
    {sql:`CREATE TABLE IF NOT EXISTS "${sessions}" (hash TEXT PRIMARY KEY,expires INTEGER NOT NULL,verifier TEXT NOT NULL)`},
    {sql:`CREATE TABLE IF NOT EXISTS "${marker}" (seeded INTEGER PRIMARY KEY)`},
    ...fixtures.map(([id,title,details,signup,pinned,color,subtitle])=>({sql:`INSERT OR IGNORE INTO "${flyers}" (id,title,details,signupUrl,pinned,mime,image) SELECT ?,?,?,?,?,?,? WHERE NOT EXISTS (SELECT 1 FROM "${marker}")`,params:[id,title,details,signup,pinned,'image/svg+xml',Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="960" height="650" viewBox="0 0 960 650"><rect width="960" height="650" fill="${color}"/><circle cx="800" cy="100" r="250" fill="#ffffff" opacity=".07"/><rect x="40" y="40" width="880" height="570" rx="16" fill="none" stroke="#fff" opacity=".5"/><g fill="#fff" text-anchor="middle" font-family="Georgia, serif"><text x="480" y="155" font-size="28">CHRIST FOR EVERYONE • MOCK EVENT</text><text x="480" y="300" font-size="46">${title}</text><text x="480" y="365" font-size="30">${subtitle}</text><text x="480" y="475" font-size="32">${details}</text></g></svg>`.replace(/&/g,'&amp;')).toString('base64')]})),
    {sql:`INSERT OR IGNORE INTO "${marker}" (seeded) VALUES (1)`},
  ];
}
export async function managePreview({pr,account,token,cleanup=false,fetchApi=fetch}) {
  const statements=previewStatements(pr,cleanup);
  if(!/^[a-f0-9]{32}$/.test(account ?? '')||!token)throw new Error('Cloudflare account and token required');
  const url=`https://api.cloudflare.com/client/v4/accounts/${account}/d1/database/${SHARED_DB.database_id}`;
  const headers={Authorization:`Bearer ${token}`,'Content-Type':'application/json'};
  const info=await fetchApi(url,{headers,signal:AbortSignal.timeout(30000)});
  const meta=await info.json();
  if(!info.ok||!meta.success||meta.result.name!=='preview-shared'||meta.result.uuid!==SHARED_DB.database_id)throw new Error('Shared preview D1 identity not verified (HTTP '+info.status+'); verify deployment token has D1 Edit');
  const response=await fetchApi(url+'/query',{method:'POST',headers,body:JSON.stringify({batch:statements.map(s=>s.params?{...s,params:s.params.map(String)}:s)}),signal:AbortSignal.timeout(30000)});
  const result=await response.json();
  if(!response.ok||!result.success||!result.result.every(r=>r.success))throw new Error('Shared preview data operation failed');
}
if(import.meta.url===pathToFileURL(process.argv[1]).href) await managePreview({pr:process.env.PR_NUMBER,account:process.env.CLOUDFLARE_ACCOUNT_ID,token:process.env.CLOUDFLARE_API_TOKEN,cleanup:process.argv.includes('--cleanup')});
