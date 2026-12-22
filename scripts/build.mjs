import { mkdir, rm, copyFile, readFile, writeFile } from "node:fs/promises";

// Publish site files only; repository files and credentials must never be assets.
await rm("dist", { recursive: true, force: true });
await mkdir("dist", { recursive: true });
for (const folder of ["qa", "admin"]) {
  await mkdir(`dist/${folder}`, { recursive: true });
}
for (const file of [
  "index.html", "carousel.js", "favicon.svg", "theme.css", "theme.js",
  "qa/index.html", "qa/qa.css", "qa/qa-client.js",
  "admin/index.html", "admin/admin.css", "admin/admin.js",
]) {
  await copyFile(file, `dist/${file}`);
}

if (process.env.CFE_PREVIEW === '1') {
  const { DEMO_CODE } = await import('../preview.js');
  await writeFile('dist/favicon.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="14" fill="#e17916"/><path d="M29 8h6v14h13v6H35v27h-6V28H16v-6h13z" fill="#fff"/><circle cx="51" cy="51" r="11" fill="#173b42"/><text x="51" y="55" text-anchor="middle" font-size="12" font-weight="bold" fill="#fff">P</text></svg>');
  for (const path of ['dist/index.html','dist/qa/index.html','dist/admin/index.html']) {
    let html=await readFile(path,'utf8');
    html=html.replace(/<title>/,'<title>PREVIEW · ').replace(/<body[^>]*>/, match => match+'<aside class="preview-banner">PR PREVIEW · Published Q&amp;A · Mock flyers only</aside>');
    if(path.includes('/admin/')) html=html.replace('id="code"','id="code" value="'+DEMO_CODE+'"').replace('<label for="code">Access code</label>','<p>Demo code is pre-filled. Never enter your real access code or real personal data.</p><label for="code">Demo access code</label>');
    if(path==='dist/index.html') html=html.replace('</style>','.preview-banner{background:#e17916;color:#111;text-align:center;padding:8px;font:600 14px system-ui}</style>');
    await writeFile(path,html);
  }
  for (const css of ['dist/qa/qa.css','dist/admin/admin.css']) await writeFile(css, (await readFile(css,'utf8'))+'\n.preview-banner{background:#e17916;color:#111;text-align:center;padding:8px;font:600 14px system-ui}\n');
}
