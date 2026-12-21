// Static Vercel build. Only public browser settings go into the site.
import {readFile, writeFile, mkdir, copyFile} from 'node:fs/promises';

const url = process.env.SUPABASE_URL?.trim() ?? '';
const key = process.env.SUPABASE_PUBLISHABLE_KEY?.trim() ?? '';
if (!/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(url)) {
  throw new Error('Set SUPABASE_URL to the project URL without a trailing slash.');
}
if (!/^sb_publishable_[A-Za-z0-9_-]{16,200}$/.test(key)) {
  throw new Error('Set SUPABASE_PUBLISHABLE_KEY to a browser publishable key only.');
}
let html = await readFile('index.html', 'utf8');
for (const [token,value] of [['IPEM_PROJECT_URL',url],['IPEM_PUBLIC_KEY',key]]) {
  if (html.split(token).length !== 2) throw new Error('Unexpected portal template.');
  html = html.replace(token,value);
}
await mkdir('dist',{recursive:true});
await writeFile('dist/index.html',html);
for (const file of ['manifest.webmanifest','sw.js','apple-touch-icon.png','icon-192.png','icon-512.png','icon-maskable.png']) {
  await copyFile(file,'dist/'+file);
}
