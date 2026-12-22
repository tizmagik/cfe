import { searchQA } from './qa.js';
import { lexicalQA, topicsQA } from './qa-lexical.js';
import { flyers } from './flyers.js';
import { QA_PATHS, publishedQA, previewNamespace, scopedDB } from './preview.js';

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/.well-known/deployment") {
      return Response.json(
        { commit: env.DEPLOYMENT_SHA },
        { headers: { "Cache-Control": "no-store" } },
      );
    }
    // Preserve the current canonical hostname without redirecting PR previews.
    if (url.hostname === "christforeveryone.org") {
      url.hostname = "www.christforeveryone.org";
      return Response.redirect(url.toString(), 301);
    }
    const isPreview = env.QA_ENVIRONMENT === 'preview';
    const prefix = previewNamespace(request, env);
    if (isPreview && !prefix) return new Response('Invalid preview', {status:403});
    let response;
    if (url.pathname === '/qa') {
      url.pathname = '/qa/';
      response = Response.redirect(url.toString(), 308);
    } else if (url.pathname === '/api/flyers' || url.pathname.startsWith('/api/flyers/')) {
      response = await flyers(request, isPreview ? {...env, QA_DB:scopedDB(env.QA_DB,prefix)} : env);
    } else if (isPreview && QA_PATHS.has(url.pathname)) {
      response = await publishedQA(request);
    } else if (url.pathname === '/api/qa/lexical') {
      response = await lexicalQA(request, env);
    } else if (url.pathname === '/api/qa/topics') {
      response = await topicsQA(request, env);
    } else if (url.pathname === '/api/qa/search') {
      response = await searchQA(request, env);
    } else if (url.pathname.startsWith('/api/')) {
      response = Response.json({ error: 'Not found' }, { status: 404 });
    } else {
      response = await env.ASSETS.fetch(request);
    }
    if (url.pathname === '/admin' || url.pathname.startsWith('/admin/')) {
      response = new Response(response.body, response);
      response.headers.set('Cache-Control', 'no-store');
      response.headers.set('X-Robots-Tag', 'noindex, nofollow');
      response.headers.set('Referrer-Policy', 'no-referrer');
      response.headers.set('Content-Security-Policy',
        "default-src 'self'; img-src 'self' blob:; base-uri 'none'; frame-ancestors 'none'; form-action 'self'; object-src 'none'");
    }
    if (/^pr-[1-9]\d*\.christforeveryone\.org$/.test(url.hostname)) {
      const preview = new Response(response.body, response);
      preview.headers.set("X-Robots-Tag", "noindex, nofollow");
      return preview;
    }
    return response;
  },
};
