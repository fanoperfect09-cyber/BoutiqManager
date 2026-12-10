import { NextResponse } from 'next/server';
import { PDFDocument,StandardFonts,rgb } from 'pdf-lib';
import { requireSession } from '@/lib/auth/session';
import { getEntitlements,assertFeature,consumePdfExport,releasePdfExport } from '@/lib/entitlements';

function collectText(node:any,out:string[]=[]):string[]{
 if(!node||typeof node!=='object')return out;
 if(node.type==='text'&&typeof node.text==='string')out.push(node.text);
 if(node.type==='hardBreak')out.push('\n');
 if(Array.isArray(node.content)){for(const child of node.content)collectText(child,out);}
 if(['paragraph','heading','listItem','blockquote'].includes(node.type))out.push('\n');
 return out;
}
export async function GET(_req:Request,{params}:{params:Promise<{id:string}>}){
 try{
  const {id}=await params;const s=await requireSession();
  const ent=await getEntitlements(s.workspaceId);assertFeature(ent.plan,'ebook_pro');
  const [{data:book,error},{data:chapters,error:chapterError}]=await Promise.all([
   s.supabase.from('ebooks').select('title,author,description').eq('id',id).eq('workspace_id',s.workspaceId).single(),
   s.supabase.from('ebook_chapters').select('title,content,position').eq('ebook_id',id).eq('workspace_id',s.workspaceId).order('position')
  ]);
  if(error||chapterError||!book)return NextResponse.json({error:'Ebook introuvable.'},{status:404});
  await consumePdfExport(s.workspaceId,ent.plan);
  try{
   const pdf=await PDFDocument.create();const font=await pdf.embedFont(StandardFonts.Helvetica);const bold=await pdf.embedFont(StandardFonts.HelveticaBold);
   let page=pdf.addPage([595.28,841.89]);let y=780;const margin=56;
   const draw=(text:string,size=11,isBold=false)=>{
    const lines=text.replace(/\r/g,'').split('\n').flatMap(line=>{
      const words=line.split(/\s+/);const out:string[]=[];let cur='';
      for(const word of words){const test=cur?cur+' '+word:word;if((isBold?bold:font).widthOfTextAtSize(test,size)>595.28-2*margin&&cur){out.push(cur);cur=word;}else cur=test;}if(cur)out.push(cur);return out;
    });
    for(const line of lines){if(y<60){page=pdf.addPage([595.28,841.89]);y=780;}page.drawText(line,{x:margin,y,size,font:isBold?bold:font,color:rgb(0.12,0.16,0.22)});y-=size+6;}
   };
   draw(book.title,24,true);y-=8;if(book.author)draw(book.author,12);if(book.description){y-=10;draw(book.description,10);}
   for(const chapter of chapters??[]){y-=24;draw(chapter.title,17,true);y-=8;const content=collectText(chapter.content).join('');draw(content,11);}
   const bytes=await pdf.save();
   return new NextResponse(Buffer.from(bytes),{headers:{'Content-Type':'application/pdf','Content-Disposition':`attachment; filename="${String(book.title).replace(/[^a-z0-9-_]/gi,'_').slice(0,60)||'ebook'}.pdf"`,'Cache-Control':'no-store'}});
  }catch(e){await releasePdfExport(s.workspaceId);throw e;}
 }catch(e){return NextResponse.json({error:e instanceof Error?e.message:'Export impossible.'},{status:400});}
}
