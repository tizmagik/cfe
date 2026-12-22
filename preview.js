// Fixed, published endpoints only. Never forward credentials or redirect.
export const QA_PATHS = new Set(['/api/qa/lexical','/api/qa/topics','/api/qa/search']);
export const DEMO_CODE = 'cfe-preview-demo-' + '0'.repeat(26);
export function namespace(pr) {
  if (!/^[1-9]\d*$/.test(pr ?? '')) throw new Error('PR_NUMBER must be a positive integer');
  return `cfe_pr_${pr}_`;
}
export function previewNamespace(request, env) {
  const match = new URL(request.url).hostname.match(/^pr-([1-9]\d*)\.christforeveryone\.org$/);
  return match && env.QA_ENVIRONMENT === 'preview' && env.PR_NAMESPACE === namespace(match[1]) ? env.PR_NAMESPACE : null;
}
export function scopedDB(db, prefix) {
  if (!/^cfe_pr_[1-9]\d*_$/.test(prefix)) throw new Error('Invalid preview namespace');
  return {
    prepare: sql => db.prepare(sql.replace(/\b(event_flyers|flyer_sessions)\b/g, name => prefix + name)),
    batch: statements => db.batch(statements),
  };
}
export async function publishedQA(request, fetchApi = fetch) {
  const url = new URL(request.url);
  const headers = {'Cache-Control':'no-store','X-Robots-Tag':'noindex, nofollow'};
  if (!QA_PATHS.has(url.pathname)) return Response.json({error:'Not found'}, {status:404,headers});
  if (request.method !== 'GET') return Response.json({error:'Method not allowed'}, {status:405,headers:{...headers,Allow:'GET'}});
  try {
    const target = new URL(url.pathname + url.search, 'https://www.christforeveryone.org');
    const response = await fetchApi(target, {method:'GET', headers:{Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(15000)});
    if (!response.headers.get('Content-Type')?.includes('application/json')) throw new Error('Unexpected response');
    const data = await response.json();
    return Response.json(data, {status:response.status,headers});
  } catch {
    return Response.json({error:'Published Q&A is temporarily unavailable.'},{status:503,headers});
  }
}
