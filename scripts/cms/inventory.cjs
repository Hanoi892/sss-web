'use strict';
// Read-only CMS migration inventory. No database or deployment writes.
const fs=require('node:fs/promises');
const path=require('node:path');
const crypto=require('node:crypto');
const zlib=require('node:zlib');
const sha=v=>crypto.createHash('sha256').update(v).digest('hex');
const gzip=v=>zlib.gzipSync(v);
const config=require('./site-config.cjs');
function publicPath(relative){
  const parts=relative.split('/');
  if(parts.at(-1)!=='index.html'||parts.some(x=>!x||x==='.'||x==='..'||x.startsWith('.')||['admin','api','node_modules','public','tests','scripts','lib','docs','cms'].includes(x)))return null;
  return '/'+parts.slice(0,-1).join('/')+(parts.length>1?'/':'');
}
function sitemapPaths(xml,origin){
  const entries=[];
  for(const m of xml.matchAll(/<loc>\s*([^<]+)\s*<\/loc>/gi)){
    const u=new URL(m[1].trim());if(u.origin!==origin)throw Error('Sitemap origin mismatch: '+u.origin);
    if(u.search||u.hash||!u.pathname.endsWith('/')||/^\/(?:admin|api)(?:\/|$)/.test(u.pathname))throw Error('Invalid sitemap path: '+u.pathname);
    entries.push(u.pathname);
  }
  if(!entries.length||new Set(entries).size!==entries.length)throw Error('Empty or duplicate sitemap entries');
  return entries;
}
async function walk(root,rel=''){
  const out=[];
  for(const e of await fs.readdir(path.join(root,rel),{withFileTypes:true})){
    if(e.name.startsWith('.')||['admin','api','node_modules','public','tests','scripts','lib','docs','cms'].includes(e.name))continue;
    const p=rel?rel+'/'+e.name:e.name;
    if(e.isDirectory())out.push(...await walk(root,p));else if(e.isFile()&&publicPath(p))out.push(p);
  }
  return out.sort();
}
async function request(url,accept){
  const r=await fetch(url,{redirect:'manual',headers:{accept},signal:AbortSignal.timeout(20000)});
  if(r.status!==200) return {status:r.status,redirect:r.headers.get('location')};
  const type=r.headers.get('content-type')||'';
  if(!type.includes(accept==='text/html'?'text/html':'xml'))throw Error('Unexpected content type: '+type);
  const chunks=[];let size=0;
  for await(const chunk of r.body){size+=chunk.length;if(size>8*1024*1024)throw Error('Response too large');chunks.push(Buffer.from(chunk));}
  return {status:r.status,body:Buffer.concat(chunks)};
}
async function run(){
  const root=path.resolve(__dirname,'../..',config.sourceRoot);
  const output=process.argv[2];if(!output)throw Error('Supply a new archive directory outside the repository');
  const dest=path.resolve(output),repo=path.resolve(__dirname,'../..');
  if(dest===repo||dest.startsWith(repo+path.sep))throw Error('Archive must be outside repository');
  await fs.mkdir(dest,{recursive:false,mode:0o700});
  const origin=config.origin;
  const liveSitemap=await request(origin+'/sitemap.xml','application/xml');
  if(liveSitemap.status!==200)throw Error('Live sitemap HTTP '+liveSitemap.status);
  await fs.writeFile(path.join(dest,'sitemap-live.xml'),liveSitemap.body,{flag:'wx'});
  const indexed=new Set(sitemapPaths(liveSitemap.body.toString('utf8'),origin));
  const sourceFiles=await walk(root);
  const sourceMap=new Map(sourceFiles.map(f=>[publicPath(f),f]));
  const urls=[...new Set([...indexed,...sourceMap.keys()])].sort();
  const rows=[];
  for(const url of urls){
    const id=sha(url),file=sourceMap.get(url);const row={url,indexed:indexed.has(url),sourcePath:file||null,id};
    if(file){const raw=await fs.readFile(path.join(root,file));row.sourceSha256=sha(raw);await fs.writeFile(path.join(dest,id+'.source.html.gz'),gzip(raw),{flag:'wx'});}
    try{const live=await request(origin+url,'text/html');row.httpStatus=live.status;row.redirect=live.redirect||null;
      if(live.body){row.liveSha256=sha(live.body);await fs.writeFile(path.join(dest,id+'.live.html.gz'),gzip(live.body),{flag:'wx'});}
    }catch(e){row.error=e.message;}
    rows.push(row);
  }
  const manifest={site:config.site,origin,createdAt:new Date().toISOString(),sourceCount:sourceFiles.length,sitemapCount:indexed.size,liveCount:rows.filter(x=>x.liveSha256).length,rows};
  await fs.writeFile(path.join(dest,'manifest.json'),JSON.stringify(manifest,null,2),{flag:'wx'});
  console.log(JSON.stringify({sourceCount:manifest.sourceCount,sitemapCount:manifest.sitemapCount,liveCount:manifest.liveCount,unresolved:rows.filter(r=>r.indexed&&!r.liveSha256).length}));
  if(rows.some(r=>r.indexed&&!r.liveSha256))process.exitCode=1;
}
if(require.main===module)run().catch(e=>{console.error(e.message);process.exitCode=1;});
module.exports={publicPath,sitemapPaths,sha};
