// Isolated editorial review: never read the live article database, even during deployment.
if(['codex/aq-editorial-workspaces-preview','codex/aq-reader-review-fix','codex/aq-article-rating-preview','codex/aq-reader-workspace-preview','codex/aq-legal-glossary-preview','codex/aq-legal-policy-review'].includes(process.env.VERCEL_GIT_COMMIT_REF)){
  const {mkdir,writeFile,copyFile}=await import('node:fs/promises');
  const {execFileSync}=await import('node:child_process');
  await mkdir('seo-deploy-preview',{recursive:true});
  execFileSync('python3',['tests/build-workspace-preview.py','seo-deploy-preview/index.html'],{stdio:'inherit'});
  await writeFile('seo-deploy-preview/robots.txt','User-agent: *\nDisallow: /\n');
  await writeFile('seo-deploy-preview/_headers','/*\n  X-Robots-Tag: noindex, nofollow\n');
  if(['codex/aq-reader-review-fix','codex/aq-article-rating-preview','codex/aq-reader-workspace-preview'].includes(process.env.VERCEL_GIT_COMMIT_REF))await copyFile('tests/reader-review-smoke.html','seo-deploy-preview/reader-review-smoke.html');
  if(process.env.VERCEL_GIT_COMMIT_REF==='codex/aq-legal-policy-review'){
    await copyFile('tests/reader-privacy-smoke.html','seo-deploy-preview/reader-privacy-smoke.html');
    for(const file of ['privacy-policy.html','privacy-policy.js','general-conditions.html','aq-requested-features.css','aq-requested-navigation.js'])await copyFile(file,'seo-deploy-preview/'+file);
  }
  console.log('Isolated editorial workspace built with synthetic data; no production requests.');
} else {
  // Existing release/SEO workflow unchanged.
  process.env.SUPABASE_URL ||= 'https://vmrhohvvdapvebxxiilu.supabase.co';
  process.env.SUPABASE_PUBLISHABLE_KEY ||= 'sb_publishable_00z1UqTfpp_24yZf3-_KKA_l2sa41-3';
  await import('./generate-seo-preview.mjs');
  await import('./apply-approved-article-logo.mjs');
  await import('./verify-seo-preview.mjs');
  await import('./assemble-seo-deploy-preview.mjs');
  await import('./smoke-test-seo-preview.mjs');
}
