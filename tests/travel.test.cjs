const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path');
const {parseHTML}=require('linkedom');
const root=path.resolve(__dirname,'..');
const cities=['danang','hanoi','hochiminh','nhatrang'];
const venues=require('../lib/venues.json');
const active=new Set(venues.map(v=>v.page));
const files=fs.readdirSync(path.join(root,'travel'),{recursive:true}).filter(p=>p.endsWith('index.html'));
const sitemap=fs.readFileSync(path.join(root,'sitemap.xml'),'utf8');
function read(p){return parseHTML(fs.readFileSync(path.join(root,p),'utf8')).document;}
test('travel pages have distinct canonical URLs and resolvable navigation',()=>{
 const titles=new Set();
 for(const p of files){
  const doc=read('travel/'+p),url='/travel/'+p.replace(/index.html$/,'');
  assert.equal(doc.querySelectorAll('h1').length,1,p);
  const canonical=doc.querySelector('link[rel=canonical]').getAttribute('href');
  assert.equal(canonical,'https://dongbamjeong.com'+url);
  assert.ok(sitemap.includes('<loc>'+canonical+'</loc>'),p);
  assert.ok(!titles.has(doc.title),doc.title);titles.add(doc.title);
  assert.equal(doc.querySelector('meta[name=robots]').content,'index,follow');
  for(const a of doc.querySelectorAll('a[href]')){
   const href=a.getAttribute('href');
   if(href.startsWith('#'))assert.ok(doc.getElementById(href.slice(1)),`${p}: ${href}`);
   if(href.startsWith('/')){
    const dest=href.split('#')[0].split('?')[0];
    assert.ok(fs.existsSync(path.join(root,dest,dest.endsWith('/')?'index.html':'')),`${p}: ${href}`);
   }
  }
 }
});
test('travel venue cards are active and stay within the selected city',()=>{
 for(const p of files){
  const doc=read('travel/'+p);
  for(const section of doc.querySelectorAll('[data-travel-venues]')){
   const city=section.getAttribute('data-travel-venues');assert.ok(cities.includes(city));
   for(const a of section.querySelectorAll('.tg-card')){
    const href=a.getAttribute('href');assert.ok(active.has(href),href);assert.ok(href.startsWith('/'+city+'/'),href);
   }
  }
 }
 for(const v of venues.filter(v=>cities.includes(v.page.split('/')[1]))){
  const city=v.page.split('/')[1],doc=read(v.page.slice(1)+'index.html');
  const section=doc.querySelector('[data-travel-related]');assert.ok(section,v.page);
  for(const a of section.querySelectorAll('a'))assert.ok(a.getAttribute('href').startsWith('/travel/'+city+'/'),v.page);
 }
});
test('FAQ structured data matches visible questions and answers',()=>{
 for(const p of files){
  const doc=read('travel/'+p);
  const data=JSON.parse(doc.querySelector('script[type="application/ld+json"]').textContent);
  const schema=data['@graph'].find(x=>x['@type']==='FAQPage');
  const visible=[...doc.querySelectorAll('.tg-faq')];
  if(!visible.length){assert.ok(!schema);continue;}
  assert.equal(schema.mainEntity.length,visible.length);
  visible.forEach((q,i)=>{assert.equal(schema.mainEntity[i].name,q.querySelector('summary').textContent);assert.equal(schema.mainEntity[i].acceptedAnswer.text,q.querySelector('p').textContent);});
 }
});
