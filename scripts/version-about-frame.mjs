import { createHash } from 'node:crypto';
import { readFile,writeFile } from 'node:fs/promises';
import { join } from 'node:path';
// A new filename is generated whenever the approved About page changes.
// The stable old file remains available for existing links.
export async function versionAboutFrame(output) {
  const page=await readFile(join(output,'aq-approved-about.html'));
  const name='aq-approved-about-'+createHash('sha256').update(page).digest('hex').slice(0,16)+'.html';
  const indexPath=join(output,'index.html');
  const index=await readFile(indexPath,'utf8');
  const old='f.src="/aq-approved-about.html"';
  if(index.split(old).length!==2)throw Error('Expected exactly one lazy About iframe source');
  await writeFile(join(output,name),page);
  await writeFile(indexPath,index.replace(old,'f.src="/'+name+'"'));
  return name;
}
