import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,readdir,unlink} from 'node:fs/promises';
import {join,relative} from 'node:path';
import {execFileSync} from 'node:child_process';
import {transform} from 'esbuild';

const digest=bytes=>createHash('sha256').update(bytes).digest('hex');

// Pin the early launch scripts after the final HTML transformation. The two
// setup placeholders are meta values and cannot change these hashes.
function deploymentConfig(config,html) {
  const project=process.env.IPEM_CSP_ORIGIN;
  if(project!==undefined && !/^https:\/\/[a-z0-9]{20}\.supabase\.co$/.test(project))
    throw Error('IPEM_CSP_ORIGIN must be a Supabase project origin');
  const inline=Array.from(html.matchAll(/<script>([\s\S]*?)<\/script>/g),match=>match[1]);
  if(inline.length!==2 || inline.some(code=>code.includes('IPEM_')))
    throw Error('Review launch scripts before changing the CSP');
  const hashes=inline.map(code=>"'sha256-"+createHash('sha256').update(code).digest('base64')+"'");
  const policy=[
    "default-src 'none'", "base-uri 'none'", "frame-ancestors 'none'", "form-action 'self'",
    "script-src 'self' "+hashes.join(' '), "script-src-attr 'none'",
    // The settings shadow tree and runtime layout still use inline styles.
    "style-src 'self' 'unsafe-inline'", "font-src 'self'", "img-src 'self' data: blob:",
    "connect-src 'self' "+(project??'https://*.supabase.co'),
    "manifest-src 'self'", "worker-src 'self'", "object-src 'none'"
  ].join('; ');
  config.headers.find(rule=>rule.source==='/(.*)').headers.push({
    key:'Content-Security-Policy',value:policy
  });
  return JSON.stringify(config,null,2)+'\n';
}

export async function buildApp(dir,template,js,staffCSS,flight) {
  const out=join(dir,'pwa');
  const files=new Map();
  const assets={};
  const read=path=>readFile(new URL(path,import.meta.url));
  function add(name,bytes,isPublic=true){
    files.set(name,bytes);
    if (isPublic) assets[name]=digest(bytes);
    return './'+name;
  }
  const asset=(name,ext,bytes,isPublic)=>add('assets/'+name+'-'+digest(bytes).slice(0,16)+'.'+ext,bytes,isPublic);
  add('manifest.webmanifest',await read('manifest.webmanifest'));

  // Follow static imports only. Loading the desk is always an explicit decision
  // by the client, never a consequence of installing the offline app.
  const graph=js.metafile.outputs;
  const entry=Object.keys(graph).find(path=>graph[path].entryPoint==='client.js');
  const initial=new Set();
  function visit(path){
    if(initial.has(path))return;
    initial.add(path);
    for(const ref of graph[path].imports) if(ref.kind==='import-statement')visit(ref.path);
  }
  visit(entry);
  for(const path of initial){
    const privateInput=Object.keys(graph[path].inputs).find(name=>
      /^(staff|account-security|editors|plan-admin|.*-editor)\.js$/.test(name) ||
      name.includes('@supabase/auth-js/'));
    if(privateInput)throw Error('Staff code in the guest bundle: '+privateInput);
  }
  for (const file of js.outputFiles) {
    const path=relative(out,file.path);
    add(path,file.contents,initial.has('dist/pwa/'+path));
  }
  const preload=[...initial].filter(path=>path!==entry)
    .map(path=>`<link rel="modulepreload" href="./${relative('dist/pwa',path)}">`).join('');
  template=template.replace('<script></script>',`<script type="module" src="./${relative('dist/pwa',entry)}"></script>`);

  const crest=Buffer.from(template.match(/--crest:url\("data:image\/png;base64,([^"]+)/)[1],'base64');
  const logo=asset('crest','png',crest);
  const plane=asset('flight','svg',flight);
  template=template.replaceAll(flight,`<img class="flight" src="${plane}" width="360" height="176" aria-hidden="true" alt="">`);
  const fonts=[];
  const styles=template.match(/<style>([\s\S]*?)<\/style>/)[1]
    .replace(/data:image\/png;base64,[\w+/=]+/g,'.'+logo)
    .replace(/data:font\/woff2;base64,([\w+/=]+)/g,(_,b64)=>{
      const url=asset('font','woff2',Buffer.from(b64,'base64'));
      fonts.push(`<link rel="preload" as="font" type="font/woff2" crossorigin href="${url}">`);
      return '.'+url;
    });
  const css=async text=>(await transform(text,{loader:'css',minify:true})).code;
  const main=asset('public','css',await css(styles));
  const desk=asset('staff','css',await css(staffCSS),false);
  const link=`<link rel="stylesheet" href="${main}">`;
  template=template.replace(/<style>[\s\S]*?<\/style>/,link+fonts.join('')+preload+
    `<meta name="ipem-staff-style" content="${desk}">`).replace(/data:image\/png;base64,[\w+/=]+/g,logo);

  // This large, bilingual form was immediately discarded when scripting was
  // enabled. Keep the interactive CSS-only example accessible without JS.
  const fallback=/<!-- START generated schedule -->[\s\S]*?<!-- END generated schedule -->/;
  const sample=template.replace(/<script[^>]*>[\s\S]*?<\/script>/g,'')
    .replace(/<meta name="ipem-[^>]+>|<link rel="modulepreload"[^>]+>/g,'');
  add('example.html',sample,false);
  template=template.replace(fallback,'<noscript><a class="text-link" href="./example.html#schedule">Ver ejemplo de horarios / View sample timetable</a></noscript>');
  // These two classic scripts share global lexical bindings with the portal.
  // Keep their order and their top-level names intact.
  const scripts=/<script id="portal-data">([\s\S]*?)<\/script>\s*<script>([\s\S]*?)<\/script>/;
  const [,data,ui]=template.match(scripts);
  const core=asset('timetable','js',(await transform(data+'\n'+ui,{minifyWhitespace:true,minifySyntax:true})).code);
  template=template.replace(scripts,`<script defer src="${core}"></script>`);
  if (template.includes('base64,') || fonts.length!==2) throw Error('Check embedded resources');

  for (const [name,size,margin] of [['icon-192',192,0.08],['icon-512',512,0.08],
    ['icon-maskable',512,0.16],['apple-touch-icon',180,0.1]]) {
    const edge=Math.floor(size*(1-2*margin));
    const png=execFileSync('magick',['png:-','-resize',edge+'x'+edge,'-gravity','center',
      '-background','#fff4c6','-extent',size+'x'+size,'-alpha','remove','-alpha','off',
      '-strip','-colors','256','PNG8:-'],{input:crest});
    add(name+'.png',png);
  }
  const config=deploymentConfig(JSON.parse(await read('vercel.json')),template);
  add('vercel.json',config,false);
  const code=(await read('sw.js')).toString().replace('SHELL_DIGEST',digest(template))
    .replace('PUBLIC_ASSETS',JSON.stringify(assets));
  // Header-only releases also need a fresh cached document for offline use.
  add('sw.js',code.replace('BUILD_ID',digest(code+config).slice(0,16)),false);
  for(const sub of ['scripts','assets']){
    await mkdir(join(out,sub),{recursive:true});
    for(const file of await readdir(join(out,sub))) {
      if (/^[\w-]+-(?:[A-Z0-9]{8}|[a-f0-9]{16})\.(?:woff2|png|css|svg|js)$/.test(file)
          && !files.has(sub+'/'+file)) await unlink(join(out,sub,file));
    }
  }
  for(const [name,bytes] of files) await writeFile(join(out,name),bytes);
  return template;
}
