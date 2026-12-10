'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireWritableSession } from '@/lib/auth/session';
import { getEntitlements, assertFeature } from '@/lib/entitlements';

export async function createEbook(formData:FormData){
 const s=await requireWritableSession(['owner','admin','editor']);
 const ent=await getEntitlements(s.workspaceId);assertFeature(ent.plan,'ebook_pro');
 const title=String(formData.get('title')??'').trim().slice(0,180);
 if(!title)throw new Error('Titre obligatoire.');
 const {data,error}=await s.supabase.from('ebooks').insert({workspace_id:s.workspaceId,title,author:String(formData.get('author')??'').slice(0,120),language:s.locale,created_by:s.userId}).select('id').single();
 if(error)throw error;
 const {error:chapterError}=await s.supabase.from('ebook_chapters').insert({ebook_id:data.id,workspace_id:s.workspaceId,position:1,title:'Introduction',content:{type:'doc',content:[{type:'paragraph'}]}});
 if(chapterError)throw chapterError;
 revalidatePath('/fr/app/ebooks');revalidatePath('/en/app/ebooks');
 redirect(`/${s.locale}/app/ebooks/${data.id}`);
}

export async function saveChapter(formData:FormData){
 const s=await requireWritableSession(['owner','admin','editor']);
 const id=String(formData.get('chapterId')??'');const title=String(formData.get('title')??'').trim().slice(0,180);
 let content:unknown;
 try{content=JSON.parse(String(formData.get('content')??''));}catch{throw new Error('Contenu invalide.');}
 if(!/^[0-9a-f-]{36}$/i.test(id)||!title||!content||typeof content!=='object')throw new Error('Données du chapitre invalides.');
 const {error}=await s.supabase.from('ebook_chapters').update({title,content,updated_at:new Date().toISOString()}).eq('id',id).eq('workspace_id',s.workspaceId);
 if(error)throw error;
 revalidatePath('/fr/app/ebooks');revalidatePath('/en/app/ebooks');
}

export async function addChapter(formData:FormData){
 const s=await requireWritableSession(['owner','admin','editor']);
 const ebookId=String(formData.get('ebookId')??'');
 const {data:existing,error}=await s.supabase.from('ebook_chapters').select('position').eq('ebook_id',ebookId).eq('workspace_id',s.workspaceId).order('position',{ascending:false}).limit(1).maybeSingle();
 if(error)throw error;
 const {error:insertError}=await s.supabase.from('ebook_chapters').insert({ebook_id:ebookId,workspace_id:s.workspaceId,position:(existing?.position??0)+1,title:'Nouveau chapitre',content:{type:'doc',content:[{type:'paragraph'}]}});
 if(insertError)throw insertError;
 revalidatePath('/fr/app/ebooks');revalidatePath('/en/app/ebooks');
}

export async function updateEbookMeta(formData:FormData){
 const s=await requireWritableSession(['owner','admin','editor']);
 const id=String(formData.get('ebookId')??'');
 const title=String(formData.get('title')??'').trim().slice(0,180);
 const author=String(formData.get('author')??'').trim().slice(0,120);
 const description=String(formData.get('description')??'').trim().slice(0,2000);
 if(!title)throw new Error('Titre obligatoire.');
 const {error}=await s.supabase.from('ebooks').update({title,author,description}).eq('id',id).eq('workspace_id',s.workspaceId);
 if(error)throw error;
 revalidatePath('/fr/app/ebooks');revalidatePath('/en/app/ebooks');
}
