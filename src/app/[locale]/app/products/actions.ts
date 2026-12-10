'use server';
import { revalidatePath } from 'next/cache';
import { requireWritableSession } from '@/lib/auth/session';
import { getEntitlements, assertCanCreate } from '@/lib/entitlements';
import { fromDatabaseError } from '@/lib/errors';

export async function createProduct(formData: FormData) {
  const s = await requireWritableSession(['owner','admin','editor']);
  const ent = await getEntitlements(s.workspaceId);
  assertCanCreate(ent, 'products');
  const name = String(formData.get('name') ?? '').trim().slice(0,160);
  const description = String(formData.get('description') ?? '').trim().slice(0,5000);
  const type = String(formData.get('type') ?? 'other');
  const price = Number(formData.get('price') ?? 0);
  const currency = String(formData.get('currency') ?? 'EUR').toUpperCase();
  const allowed = ['ebook_pdf','video_course','audio_course','checklist','template','word_doc','excel_file','file_pack','drive_link','other'];
  if (!name || !Number.isFinite(price) || price < 0 || !/^[A-Z]{3}$/.test(currency) || !allowed.includes(type)) throw new Error('Données produit invalides.');
  const { error } = await s.supabase.from('products').insert({
    workspace_id:s.workspaceId, name, description, type, price, currency, status:'draft', created_by:s.userId
  });
  if (error) throw fromDatabaseError(error) ?? error;
  revalidatePath('/fr/app/products'); revalidatePath('/en/app/products');
}

export async function updateProduct(formData: FormData) {
  const s = await requireWritableSession(['owner','admin','editor']);
  const id = String(formData.get('id') ?? '');
  const name = String(formData.get('name') ?? '').trim().slice(0,160);
  const description = String(formData.get('description') ?? '').trim().slice(0,5000);
  const price = Number(formData.get('price') ?? 0);
  const currency = String(formData.get('currency') ?? 'EUR').toUpperCase();
  const status = String(formData.get('status') ?? 'draft');
  if (!/^[0-9a-f-]{36}$/i.test(id) || !name || !Number.isFinite(price) || price < 0 || !/^[A-Z]{3}$/.test(currency) || !['draft','published','archived'].includes(status)) throw new Error('Données produit invalides.');
  const { error } = await s.supabase.from('products').update({name,description,price,currency,status}).eq('id',id).eq('workspace_id',s.workspaceId);
  if (error) throw fromDatabaseError(error) ?? error;
  revalidatePath('/fr/app/products'); revalidatePath('/en/app/products');
}

export async function archiveProduct(formData: FormData) {
  const s = await requireWritableSession(['owner','admin','editor']);
  const id = String(formData.get('id') ?? '');
  if (!/^[0-9a-f-]{36}$/i.test(id)) throw new Error('Identifiant invalide.');
  const { error } = await s.supabase.from('products').update({status:'archived'}).eq('id',id).eq('workspace_id',s.workspaceId);
  if (error) throw fromDatabaseError(error) ?? error;
  revalidatePath('/fr/app/products'); revalidatePath('/en/app/products');
}
