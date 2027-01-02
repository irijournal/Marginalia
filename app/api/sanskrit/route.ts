import { NextRequest, NextResponse } from 'next/server';
import { parseHTML } from 'linkedom';
import { error } from '@/lib/server/http';
export const dynamic = 'force-dynamic';
const TREE = 'https://api.github.com/repos/sarit/SARIT-corpus/git/trees/master?recursive=1';
const RAW = 'https://raw.githubusercontent.com/sarit/SARIT-corpus/master/';
const ascii = (s:string) => s.toLowerCase().normalize('NFKD').replace(/[ā]/g,'a').replace(/[ī]/g,'i').replace(/[ū]/g,'u').replace(/[ṛṝ]/g,'r').replace(/[ḷḹ]/g,'l').replace(/[ṃṁ]/g,'m').replace(/ḥ/g,'h').replace(/[ṣś]/g,'s').replace(/[ṭ]/g,'t').replace(/[ḍ]/g,'d').replace(/[ṇ]/g,'n').replace(/[ṅ]/g,'n').replace(/[ñ]/g,'n').replace(/[\u0300-\u036f]/g,'');
type Entry = { file: string; title: string; author: string; transcriber?: string; year?: string; rights: string; license: string; source: string; readable: boolean };
async function get(url: string) {
 const r = await fetch(url,{signal:AbortSignal.timeout(8000),headers:{accept:'application/vnd.github+json, text/plain'},next:{revalidate:3600}});
 if(!r.ok) throw new Error('provider'); return r.text();
}
async function metadata(file:string):Promise<Entry|null>{
 try {
  const {document}=parseHTML(await get(RAW+file));
  const title=document.querySelector('teiHeader title[type="main"]')?.textContent?.trim()||document.querySelector('teiHeader title')?.textContent?.trim()||file.replace(/\.xml$/,'').replace(/[-_]/g,' ');
  const author=document.querySelector('teiHeader titleStmt author')?.textContent?.trim()||'Unknown author';
  const transcriber=document.querySelector('teiHeader titleStmt respStmt persName')?.textContent?.trim();
  const head=document.querySelector('teiHeader')?.textContent??'';
  const target=Array.from(document.querySelectorAll('ref')).find(x=>x.getAttribute('type')==='licence')?.getAttribute('target')??'';
  const license=/by-sa\/3\.0/i.test(target)?'CC BY-SA 3.0':/by-sa\/4\.0/i.test(target)?'CC BY-SA 4.0':/by\/4\.0/i.test(target)?'CC BY 4.0':/by\/3\.0/i.test(target)?'CC BY 3.0':head.match(/CC BY-SA 4\.0|CC BY-SA 3\.0|CC BY 4\.0|CC BY 3\.0/i)?.[0]??'';
  return {file,title,author,transcriber,year:document.querySelector('teiHeader publicationStmt date')?.textContent?.trim(),license,rights:license?`SARIT e-text; ${license}; attribution required`:'Reuse terms unconfirmed; external reading only.',source:'SARIT: Search and Retrieval of Indic Texts',readable:!!license};
 } catch{return null;}
}
export async function GET(req:NextRequest){
 const q=(req.nextUrl.searchParams.get('q')??'').normalize('NFKC').trim().slice(0,100);
 if(q.length<2)return error('Search for at least two characters.',400,'query_required');
 try{
  const tree=JSON.parse(await get(TREE)) as {tree?:{path:string;type:string}[]};
  const files=(tree.tree??[]).filter(x=>x.type==='blob'&&/^[a-z0-9_-]+\.xml$/i.test(x.path)&&x.path!=='saritcorpus.xml'&&!x.path.startsWith('00-')).filter(x=>ascii(x.path).includes(ascii(q))).slice(0,12).map(x=>x.path);
  const items=(await Promise.all(files.map(metadata))).filter((x):x is Entry=>!!x);
  return NextResponse.json({items,total:items.length},{headers:{'Cache-Control':'public, s-maxage=3600, stale-while-revalidate=86400'}});
 }catch(cause){console.error('[sanskrit] catalogue failed',cause instanceof Error?cause.name:'unknown');return error('The Sanskrit catalogue is temporarily unavailable.',502,'catalogue_unavailable');}
}