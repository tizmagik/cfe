import { readFileSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { pathToFileURL } from "node:url";
import { namespace, DEMO_CODE } from "../preview.js";
export const SHARED_DB = { binding:"QA_DB",database_name:"preview-shared",database_id:"afbe452b-f733-43e4-838b-2da3c9f6d879" };
export function previewConfig(base, pr) {
  return {
    name:`cfe-pr-${pr}`, main:base.main, compatibility_date:base.compatibility_date,
    account_id:base.account_id, assets:base.assets, observability:base.observability,
    workers_dev:false,preview_urls:false,
    routes:[{pattern:`pr-${pr}.christforeveryone.org`,custom_domain:true}],
    d1_databases:[SHARED_DB],
    vars:{DEPLOYMENT_SHA:"local",QA_ENVIRONMENT:"preview",PR_NAMESPACE:namespace(pr),
      FLYER_CODE_SHA256:createHash("sha256").update(DEMO_CODE).digest("hex")},
    ratelimits:[{name:"FLYER_LOGIN_LIMITER",namespace_id:"104004",simple:{limit:8,period:60}}],
  };
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const config=previewConfig(JSON.parse(readFileSync("wrangler.jsonc","utf8")),process.env.PR_NUMBER);
  writeFileSync("wrangler.preview.json",JSON.stringify(config,null,2)+"\n");
}
