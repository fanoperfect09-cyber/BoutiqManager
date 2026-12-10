'use server';
import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { requireWritableSession } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { generateToken,hashToken } from '@/lib/crypto';

export async function attachProductFile(formData:FormData){
 const s=await requireWritableSession(['owner','admin','editor']);
 const productId=String(formData.get('productId')??'');const fileId=String(formData.get('fileId')??'');
 const [{data:product},{data:file}]=await Promise.all([
  s.supabase.from('products').select('id').eq('id',productId).eq('workspace_id',s.workspaceId).maybeSingle(),
  s.supabase.from('files').select('id').eq('id',fileId).eq('workspace_id',s.workspaceId).maybeSingle()
 ]);
 if(!product||!file)throw new Error('Produit ou fichier introuvable dans cet espace.');
 const {error}=await s.supabase.from('product_files').upsert({product_id:productId,file_id:fileId},{onConflict:'product_id,file_id'});
 if(error)throw error;
 revalidatePath(`/fr/app/products/${productId}`);revalidatePath(`/en/app/products/${productId}`);
}

export async function createDownloadLink(formData:FormData){
 const s=await requireWritableSession(['owner','admin','editor']);
 const productId=String(formData.get('productId')??'');const fileId=String(formData.get('fileId')??'');
 const maxDownloads=Math.min(20,Math.max(1,Number(formData.get('maxDownloads')??3)));
 const days=Math.min(90,Math.max(1,Number(formData.get('days')??30)));
 if(!/^[0-9a-f-]{36}$/i.test(productId)||!/^[0-9a-f-]{36}$/i.test(fileId)||!Number.isInteger(maxDownloads)||!Number.isInteger(days))throw new Error('Paramètres de livraison invalides.');
 const [{data:product},{data:file},{data:attachment,error}]=await Promise.all([
  s.supabase.from('products').select('id').eq('id',productId).eq('workspace_id',s.workspaceId).maybeSingle(),
  s.supabase.from('files').select('id').eq('id',fileId).eq('workspace_id',s.workspaceId).maybeSingle(),
  s.supabase.from('product_files').select('file_id').eq('product_id',productId).eq('file_id',fileId).maybeSingle()
 ]);
 if(error||!product||!file||!attachment)throw new Error('Produit ou fichier associé introuvable dans cet espace.');
 const token=generateToken(32);const admin=createAdminClient();
 const {error:insertError}=await admin.from('download_links').insert({
  workspace_id:s.workspaceId,file_id:fileId,token_hash:hashToken(token),
  expires_at:new Date(Date.now()+days*86400000).toISOString(),max_downloads:maxDownloads,created_by:s.userId
 });
 if(insertError)throw insertError;
 const origin=process.env.NEXT_PUBLIC_APP_URL??'';
 const link=`${origin}/api/download/${token}`;
 revalidatePath(`/fr/app/products/${productId}`);revalidatePath(`/en/app/products/${productId}`);
 redirect(`/${s.locale}/app/products/${productId}?download=${encodeURIComponent(link)}`);
}
