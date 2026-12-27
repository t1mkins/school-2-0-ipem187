import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
import {execFileSync} from 'node:child_process';

export async function buildApp(dir,template) {
  const out=join(dir,'pwa');
  await mkdir(out,{recursive:true});
  const hash=createHash('sha256').update(template);
  const read=path=>readFile(new URL(path,import.meta.url));
  const asset=async(name,bytes)=>{
    hash.update(bytes);
    await writeFile(join(out,name),bytes);
  };
  for (const name of ['manifest.webmanifest','vercel.json']) await asset(name,await read(name));
  // Package the portal's existing crest at the launcher sizes required by browsers.
  const crest=Buffer.from(template.match(/--crest:url\("data:image\/png;base64,([^"]+)/)[1],'base64');
  for (const [name,size,margin] of [['icon-192',192,0.08],['icon-512',512,0.08],
    ['icon-maskable',512,0.16],['apple-touch-icon',180,0.1]]) {
    const edge=Math.floor(size*(1-2*margin));
    const png=execFileSync('magick',['png:-','-resize',edge+'x'+edge,'-gravity','center',
      '-background','#fff4c6','-extent',size+'x'+size,'-alpha','remove','-alpha','off','-strip','PNG24:-'],{input:crest});
    await asset(name+'.png',png);
  }
  const code=(await read('sw.js')).toString();
  const shellDigest=createHash('sha256').update(template).digest('hex');
  const version=hash.update(code).digest('hex').slice(0,16);
  await writeFile(join(out,'sw.js'),code.replace('BUILD_ID',version).replace('SHELL_DIGEST',shellDigest));
}
