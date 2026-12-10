'use server';
import { revalidatePath } from 'next/cache';
import { requireWritableSession } from '@/lib/auth/session';
import { getEntitlements, assertStorageAvailable } from '@/lib/entitlements';
import { randomUUID } from 'node:crypto';

export async function uploadFile(formData:FormData){
 const s=await requireWritableSession(['owner','admin','editor']);
 const file=formData.get('file');
 if(!(file instanceof File)||file.size===0)throw new Error('Sélectionnez un fichier.');
 if(file.size>100*1024*1024)throw new Error('Fichier limité à 100 Mo par envoi.');
 const ent=await getEntitlements(s.workspaceId);assertStorageAvailable(ent,file.size);
 const original=file.name.replace(/[^\p{L}\p{N}._ -]/gu,'_').slice(0,140)||'fichier';
 const path=`${s.workspaceId}/${randomUUID()}-${original}`;
 const {error:uploadError}=await s.supabase.storage.from('files').upload(path,file,{contentType:file.type||'application/octet-stream',upsert:false});
 if(uploadError)throw uploadError;
 const {error}=await s.supabase.from('files').insert({workspace_id:s.workspaceId,name:original,storage_path:path,mime_type:file.type||null,size_bytes:file.size,created_by:s.userId});
 if(error){await s.supabase.storage.from('files').remove([path]);throw error;}
 revalidatePath('/fr/app/files');revalidatePath('/en/app/files');
}

export async function deleteFile(formData:FormData){
 const s=await requireWritableSession(['owner','admin','editor']);
 const id=String(formData.get('id')??'');
 const {data:file,error}=await s.supabase.from('files').select('id,storage_path').eq('id',id).eq('workspace_id',s.workspaceId).single();
 if(error||!file)throw new Error('Fichier introuvable.');
 const {error:removeError}=await s.supabase.storage.from('files').remove([file.storage_path]);
 if(removeError)throw removeError;
 const {error:dbError}=await s.supabase.from('files').delete().eq('id',id).eq('workspace_id',s.workspaceId);
 if(dbError)throw dbError;
 revalidatePath('/fr/app/files');revalidatePath('/en/app/files');
}


export async function downloadFile(formData:FormData){
 const {requireSession}=await import('@/lib/auth/session');const s=await requireSession();
 const id=String(formData.get('id')??'');
 const {data:file,error}=await s.supabase.from('files').select('storage_path').eq('id',id).eq('workspace_id',s.workspaceId).single();
 if(error||!file)throw new Error('Fichier introuvable.');
 const {data,error:signError}=await s.supabase.storage.from('files').createSignedUrl(file.storage_path,60);
 if(signError||!data?.signedUrl)throw signError??new Error('Lien de téléchargement indisponible.');
 const {redirect}=await import('next/navigation');
 redirect(data.signedUrl);
}
