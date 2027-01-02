import { NextRequest, NextResponse } from 'next/server';
import { parseHTML } from 'linkedom';
import { error } from '@/lib/server/http';
export const dynamic='force-dynamic';
export const maxDuration=30;
const RAW='https://raw.githubusercontent.com/sarit/SARIT-corpus/master/';
const safe=(s:string)=>/^[a-z0-9_-]+\.xml$/i.test(s)&&s!=='saritcorpus.xml';
const txt=(el:Element)=>(el.textContent??'').replace(/\s+/g,' ').trim();
export async function GET(req:NextRequest){
 const file=req.nextUrl.searchParams.get('file')??'';
 if(!safe(file))return error('That Sanskrit text is not in the catalogue.',400,'invalid_text');
 try{
  const response=await fetch(RAW+file,{signal:AbortSignal.timeout(18000),next:{revalidate:86400}});
  if(!response.ok)return error('That Sanskrit text could not be found.',404,'text_not_found');
  const xml=await response.text();
  if(xml.length>18000000)return error('This edition is too large to open in one go.',413,'text_too_large');
  const {document}=parseHTML(xml),header=document.querySelector('teiHeader')?.textContent??'';
  const target=Array.from(document.querySelectorAll('ref')).find(x=>x.getAttribute('type')==='licence')?.getAttribute('target')??'';
  const license=/by-sa\/3\.0/i.test(target)?'CC BY-SA 3.0':/by-sa\/4\.0/i.test(target)?'CC BY-SA 4.0':/by\/4\.0/i.test(target)?'CC BY 4.0':/by\/3\.0/i.test(target)?'CC BY 3.0':header.match(/CC BY-SA 4\.0|CC BY-SA 3\.0|CC BY 4\.0|CC BY 3\.0/i)?.[0];
  if(!license)return error('Reuse terms for this edition are unclear. Open the source record instead.',403,'licence_unconfirmed');
  const title=document.querySelector('teiHeader title[type="main"]')?.textContent?.trim()||document.querySelector('teiHeader title')?.textContent?.trim()||file.replace(/\.xml$/,'');
  const author=document.querySelector('teiHeader titleStmt author')?.textContent?.trim()||'Unknown author';
  const transcriber=document.querySelector('teiHeader titleStmt respStmt persName')?.textContent?.trim();
  const body=document.querySelector('text body');
  if(!body)return error('This edition has no readable text body.',422,'body_missing');
  const divs=Array.from(body.children).filter(x=>x.tagName.toLowerCase()==='div'),sections=divs.length?divs:[body];
  const chapters=sections.map((section,i)=>{
   const head=Array.from(section.children).find(x=>['head','title'].includes(x.tagName.toLowerCase()));
   const blocks:{t:'p'|'h'|'v'|'q'|'li'|'hr';x:string}[]=[];
   for(const node of Array.from(section.children)){
    const tag=node.tagName.toLowerCase();
    if(['head','title'].includes(tag)){if(node!==head)blocks.push({t:'h',x:txt(node)});continue;}
    if(tag==='lg'){const lines=Array.from(node.querySelectorAll('l')).map(txt).filter(Boolean);if(lines.length)blocks.push({t:'v',x:lines.join('\n')});continue;}
    if(['p','ab','quote'].includes(tag)){const value=txt(node);if(value)blocks.push({t:tag==='quote'?'q':'p',x:value});continue;}
    if(tag==='list'){for(const li of Array.from(node.querySelectorAll('item'))){const value=txt(li);if(value)blocks.push({t:'li',x:value});}continue;}
    if(tag==='milestone'||tag==='pb')blocks.push({t:'hr',x:''});
   }
   return {id:'c'+i,title:head?txt(head):(divs.length?`Section ${i+1}`:title),blocks};
  }).filter(ch=>ch.blocks.length);
  if(!chapters.length){const value=txt(body);if(value)chapters.push({id:'c0',title,blocks:[{t:'p' as const,x:value}]});}
  return NextResponse.json({title,author,transcriber,language:'sa',rights:`SARIT e-text, ${license}; ${transcriber ? `transcription by ${transcriber}; ` : ''}see the source edition for edition details.`,source:RAW+file,flow:{lang:'sa',chapters}},{headers:{'Cache-Control':'public, s-maxage=86400, stale-while-revalidate=604800'}});
 }catch(cause){console.error('[sanskrit] text delivery failed',cause instanceof Error?cause.name:'unknown');return error('The Sanskrit text could not be opened. Try again shortly.',502,'text_unavailable');}
}