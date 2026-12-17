'use strict';
const test=require('node:test'),assert=require('node:assert/strict');
const {publicPath,sitemapPaths,sha}=require('./inventory.cjs');
test('source routes exclude administration and non-page files',()=>{
 assert.equal(publicPath('index.html'),'/');
 assert.equal(publicPath('karaoke/sky/index.html'),'/karaoke/sky/');
 for(const x of ['admin/index.html','admin/images/index.html','api/index.html','../index.html','foo.js','public/index.html'])assert.equal(publicPath(x),null);
});
test('sitemap rejects cross-site, duplicate and restricted paths',()=>{
 const o='https://example.com',xml=(...u)=>u.map(x=>'<loc>'+x+'</loc>').join('');
 assert.deepEqual(sitemapPaths(xml(o+'/',o+'/guide/'),o),['/','/guide/']);
 for(const x of [xml(o+'/',o+'/'),xml('https://other.com/'),xml(o+'/admin/'),xml(o+'/api/'),''])assert.throws(()=>sitemapPaths(x,o));
});
test('sha256 identifies exact original bytes',()=>{assert.equal(sha('abc'),'ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');assert.notEqual(sha('abc'),sha('abc\n'));});
