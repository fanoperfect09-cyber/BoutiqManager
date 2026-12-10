'use server';
import { revalidatePath } from 'next/cache';
import { requireWritableSession } from '@/lib/auth/session';
import { createAdminClient } from '@/lib/supabase/admin';
import { ChariowClient } from '@/lib/chariow/client';
import { encryptSecret, decryptSecret } from '@/lib/crypto';
import { getEntitlements, assertCanCreate, assertFeature } from '@/lib/entitlements';
import { fromDatabaseError } from '@/lib/errors';
import { getShopifyToken,shopifyGraphql } from '@/lib/shopify/client';

export async function connectChariow(formData:FormData) {
  const s=await requireWritableSession(['owner','admin']);
  const apiKey=String(formData.get('apiKey')??'').trim();
  if(!apiKey.startsWith('sk_')||apiKey.length<12) throw new Error('Clé API Chariow invalide.');
  const remote=await new ChariowClient(apiKey).getStore();
  const storeData=(remote as any).data??remote;
  const externalId=String(storeData.id??'').trim();
  if(!externalId) throw new Error('La réponse Chariow ne contient pas d’identifiant de boutique.');
  const name=String(storeData.name??storeData.store_name??'Boutique Chariow').slice(0,120);
  const admin=createAdminClient();
  const {data:existing}=await admin.from('stores').select('id').eq('workspace_id',s.workspaceId).eq('platform','chariow').eq('external_id',externalId).maybeSingle();
  if(!existing){const ent=await getEntitlements(s.workspaceId);assertCanCreate(ent,'stores');}
  const {data:store,error}=await admin.from('stores').upsert({
    workspace_id:s.workspaceId,platform:'chariow',name,external_id:externalId,domain:null,status:'connected'
  },{onConflict:'workspace_id,platform,external_id'}).select('id').single();
  if(error||!store) throw fromDatabaseError(error)??error??new Error('Enregistrement impossible.');
  const {error:connError}=await admin.from('store_connections').upsert({
    store_id:store.id,credentials_encrypted:encryptSecret(apiKey),scopes:['store.read','products.read','sales.read'],updated_at:new Date().toISOString()
  },{onConflict:'store_id'});
  if(connError) throw connError;
  revalidatePath('/fr/app/stores'); revalidatePath('/en/app/stores');
}

const num=(v:any)=>{ if(typeof v==='number') return Number.isFinite(v)?v:null; if(typeof v==='string'&&v.trim()!=='') {const n=Number(v);return Number.isFinite(n)?n:null;} if(v&&typeof v==='object') return num(v.value); return null; };
const text=(v:any,fallback='')=>typeof v==='string'?v:fallback;

export async function syncChariow(formData:FormData) {
  const s=await requireWritableSession(['owner','admin','editor']);
  const ent=await getEntitlements(s.workspaceId); assertFeature(ent.plan,'sync');
  const storeId=String(formData.get('storeId')??'');
  if(!/^[0-9a-f-]{36}$/i.test(storeId)) throw new Error('Boutique invalide.');
  const admin=createAdminClient();
  const {data:store}=await admin.from('stores').select('id').eq('id',storeId).eq('workspace_id',s.workspaceId).eq('platform','chariow').single();
  if(!store) throw new Error('Boutique introuvable.');
  const {data:connection}=await admin.from('store_connections').select('credentials_encrypted').eq('store_id',storeId).single();
  if(!connection?.credentials_encrypted) throw new Error('Clé API manquante.');
  const api=new ChariowClient(decryptSecret(connection.credentials_encrypted));
  const [products,sales,customers,discounts]=await Promise.all([
    api.list<Record<string,any>>('/products',{},10),
    api.list<Record<string,any>>('/sales',{},10),
    api.list<Record<string,any>>('/customers',{},10),
    api.list<Record<string,any>>('/discounts',{},10)
  ]);
  let productsSynced=0,customersSynced=0,ordersSynced=0,discountsSynced=0;
  for(const p of products.items){
    const id=text(p.id); if(!id) continue;
    const price=num(p.price)??num(p.amount)??0;
    const currency=text(p.currency??p.price?.currency,'EUR').toUpperCase().slice(0,3);
    const externalUrl=text(p.url??p.checkout_url,'') || null;
    const existingLink=await admin.from('product_links').select('product_id').eq('store_id',storeId).eq('external_id',id).maybeSingle();
    if(existingLink.data?.product_id){
      const {error}=await admin.from('products').update({
        name:text(p.name??p.title,'Produit importé').slice(0,160),
        description:text(p.description).slice(0,5000),price,currency,
        status:p.status==='published'?'published':'draft'
      }).eq('id',existingLink.data.product_id).eq('workspace_id',s.workspaceId);
      if(!error) productsSynced++;
    } else {
      const {data:created,error}=await admin.from('products').insert({
        workspace_id:s.workspaceId,name:text(p.name??p.title,'Produit importé').slice(0,160),
        description:text(p.description).slice(0,5000),price,currency,type:'other',
        status:p.status==='published'?'published':'draft',created_by:s.userId
      }).select('id').single();
      if(!error&&created){
        await admin.from('product_links').insert({product_id:created.id,store_id:storeId,external_id:id,external_url:externalUrl,sync_state:'synced',last_synced_at:new Date().toISOString()});
        productsSynced++;
      }
    }
  }
  const customerMap=new Map<string,string>();
  for(const c of customers.items){
    const id=text(c.id); if(!id) continue;
    const {data:row,error}=await admin.from('customers').upsert({
      workspace_id:s.workspaceId,store_id:storeId,external_id:id,name:text(c.name),email:text(c.email)||null,
      country:text(c.country)||null,orders_count:num(c.orders_count)??0,total_spent:num(c.total_spent)??0,
      currency:text(c.currency,'EUR').toUpperCase().slice(0,3),last_order_at:c.last_order_at??null
    },{onConflict:'store_id,external_id'}).select('id').single();
    if(!error&&row){customerMap.set(id,row.id);customersSynced++;}
  }
  for(const sale of sales.items){
    const id=text(sale.id); if(!id) continue;
    const cust=sale.customer??{};
    let customerId=cust.id?customerMap.get(String(cust.id)):undefined;
    if(!customerId&&cust.id){
      const {data:row}=await admin.from('customers').upsert({
        workspace_id:s.workspaceId,store_id:storeId,external_id:String(cust.id),name:text(cust.name),email:text(cust.email)||null
      },{onConflict:'store_id,external_id'}).select('id').single();
      customerId=row?.id;
    }
    const rawStatus=text(sale.status).toLowerCase();
    const paymentStatus=rawStatus.includes('refund')?'refunded':rawStatus.includes('fail')?'failed':rawStatus.includes('abandon')?'abandoned':rawStatus.includes('pend')?'pending':rawStatus==='completed'||rawStatus==='settled'?'paid':null;
    const {error}=await admin.from('orders').upsert({
      workspace_id:s.workspaceId,store_id:storeId,external_id:id,number:text(sale.reference??sale.number??sale.id),
      customer_id:customerId??null,amount:num(sale.amount)??num(sale.total),currency:text(sale.currency??sale.amount?.currency,'EUR').toUpperCase().slice(0,3),
      payment_status:paymentStatus,delivery_status:null,ordered_at:sale.created_at??sale.date??null,raw:sale
    },{onConflict:'store_id,external_id'});
    if(!error) ordersSynced++;
  }
  for(const d of discounts.items){
    const id=text(d.id);if(!id)continue;
    const {error}=await admin.from('discount_codes').upsert({
      workspace_id:s.workspaceId,store_id:storeId,external_id:id,code:text(d.code??d.name),
      kind:text(d.type??d.kind)||null,value:num(d.value??d.amount),active:typeof d.active==='boolean'?d.active:null,
      expires_at:d.expires_at??null,usage_count:num(d.usage_count)
    },{onConflict:'store_id,external_id'});
    if(!error)discountsSynced++;
  }
  await admin.from('stores').update({last_sync_at:new Date().toISOString(),status:'connected',products_count:productsSynced,orders_count:ordersSynced,last_error:null}).eq('id',storeId);
  await admin.from('sync_logs').insert({workspace_id:s.workspaceId,store_id:storeId,kind:'full',status:(products.complete&&sales.complete&&customers.complete)?'success':'partial',stats:{products:productsSynced,orders:ordersSynced,customers:customersSynced,discounts:discountsSynced},finished_at:new Date().toISOString()});
  revalidatePath('/fr/app/stores');revalidatePath('/en/app/stores');revalidatePath('/fr/app/products');revalidatePath('/en/app/products');revalidatePath('/fr/app/orders');revalidatePath('/en/app/orders');revalidatePath('/fr/app/customers');revalidatePath('/en/app/customers');revalidatePath('/fr/app/discounts');revalidatePath('/en/app/discounts');
  return {productsSynced,ordersSynced,customersSynced,complete:products.complete&&sales.complete&&customers.complete&&discounts.complete};
}

export async function disconnectStore(formData:FormData){
  const s=await requireWritableSession(['owner','admin']);
  const id=String(formData.get('storeId')??'');
  const admin=createAdminClient();
  const {error}=await admin.from('stores').update({status:'disconnected'}).eq('id',id).eq('workspace_id',s.workspaceId);
  if(error) throw error;
  await admin.from('store_connections').delete().eq('store_id',id);
  revalidatePath('/fr/app/stores');revalidatePath('/en/app/stores');
}


export async function syncShopify(formData:FormData){
 const s=await requireWritableSession(['owner','admin','editor']);
 const ent=await getEntitlements(s.workspaceId);assertFeature(ent.plan,'sync');
 const storeId=String(formData.get('storeId')??'');
 if(!/^[0-9a-f-]{36}$/i.test(storeId))throw new Error('Boutique invalide.');
 const admin=createAdminClient();const {data:store}=await admin.from('stores').select('id').eq('id',storeId).eq('workspace_id',s.workspaceId).eq('platform','shopify').single();
 if(!store)throw new Error('Boutique Shopify introuvable.');
 const {shop,token}=await getShopifyToken(storeId,s.workspaceId);
 const productQuery=`query Products($after:String){products(first:100,after:$after){edges{cursor node{id title descriptionHtml productType status onlineStoreUrl priceRangeV2{minVariantPrice{amount currencyCode}}}} pageInfo{hasNextPage endCursor}}}`;
 const orderQuery=`query Orders($after:String){orders(first:100,after:$after,sortKey:CREATED_AT,reverse:true){edges{cursor node{id name createdAt displayFinancialStatus displayFulfillmentStatus totalPriceSet{shopMoney{amount currencyCode}} customer{id}}} pageInfo{hasNextPage endCursor}}}`;
 let productCursor:string|null=null,orderCursor:string|null=null,productsSynced=0,ordersSynced=0,customersSynced=0;
 let productsComplete=false,ordersComplete=false;
 for(let page=0;page<10;page++){
  const result=await shopifyGraphql<any>(shop,token,productQuery,{after:productCursor});
  for(const edge of result.products.edges??[]){
   const p=edge.node;const externalId=String(p.id);const price=Number(p.priceRangeV2?.minVariantPrice?.amount??0);const currency=String(p.priceRangeV2?.minVariantPrice?.currencyCode??'EUR').slice(0,3);
   const link=await admin.from('product_links').select('product_id').eq('store_id',storeId).eq('external_id',externalId).maybeSingle();
   if(link.data?.product_id){const {error}=await admin.from('products').update({name:String(p.title).slice(0,160),description:String(p.descriptionHtml??'').replace(/<[^>]*>/g,' ').slice(0,5000),price:Number.isFinite(price)?price:0,currency,status:p.status==='ARCHIVED'?'archived':p.status==='ACTIVE'?'published':'draft'}).eq('id',link.data.product_id).eq('workspace_id',s.workspaceId);if(!error)productsSynced++;}
   else{const {data:newProduct,error}=await admin.from('products').insert({workspace_id:s.workspaceId,name:String(p.title).slice(0,160),description:String(p.descriptionHtml??'').replace(/<[^>]*>/g,' ').slice(0,5000),price:Number.isFinite(price)?price:0,currency,type:'other',status:p.status==='ARCHIVED'?'archived':p.status==='ACTIVE'?'published':'draft',created_by:s.userId}).select('id').single();if(!error&&newProduct){await admin.from('product_links').insert({product_id:newProduct.id,store_id:storeId,external_id:externalId,external_url:p.onlineStoreUrl??null,sync_state:'synced',last_synced_at:new Date().toISOString()});productsSynced++;}}
  }
  productsComplete=!result.products.pageInfo.hasNextPage;productCursor=result.products.pageInfo.endCursor;if(productsComplete)break;
 }
 for(let page=0;page<10;page++){
  const result=await shopifyGraphql<any>(shop,token,orderQuery,{after:orderCursor});
  for(const edge of result.orders.edges??[]){
   const o=edge.node;const cust=o.customer;let customerId:string|undefined;
   if(cust?.id){const {data:c,error}=await admin.from('customers').upsert({workspace_id:s.workspaceId,store_id:storeId,external_id:String(cust.id),name:null,email:null,currency:String(o.totalPriceSet?.shopMoney?.currencyCode??'EUR')},{onConflict:'store_id,external_id'}).select('id').single();if(!error&&c){customerId=c.id;customersSynced++;}}
   const rawStatus=String(o.displayFinancialStatus??'').toUpperCase();
   const paymentStatus=rawStatus==='PAID'?'paid':rawStatus==='REFUNDED'?'refunded':rawStatus==='PENDING'||rawStatus==='AUTHORIZED'||rawStatus==='PARTIALLY_PAID'?'pending':rawStatus==='VOIDED'?'failed':null;
   const fulfillment=String(o.displayFulfillmentStatus??'').toUpperCase();
   const deliveryStatus=fulfillment==='FULFILLED'?'delivered':fulfillment==='UNFULFILLED'||fulfillment==='PARTIALLY_FULFILLED'?'pending':'not_applicable';
   const amount=Number(o.totalPriceSet?.shopMoney?.amount);
   const {error}=await admin.from('orders').upsert({workspace_id:s.workspaceId,store_id:storeId,external_id:String(o.id),number:String(o.name??o.id),customer_id:customerId??null,amount:Number.isFinite(amount)?amount:null,currency:String(o.totalPriceSet?.shopMoney?.currencyCode??'EUR').slice(0,3),payment_status:paymentStatus,delivery_status:deliveryStatus,ordered_at:o.createdAt,raw:o},{onConflict:'store_id,external_id'});
   if(!error)ordersSynced++;
  }
  ordersComplete=!result.orders.pageInfo.hasNextPage;orderCursor=result.orders.pageInfo.endCursor;if(ordersComplete)break;
 }
 await admin.from('stores').update({last_sync_at:new Date().toISOString(),status:'connected',products_count:productsSynced,orders_count:ordersSynced,last_error:null}).eq('id',storeId);
 await admin.from('sync_logs').insert({workspace_id:s.workspaceId,store_id:storeId,kind:'full',status:productsComplete&&ordersComplete?'success':'partial',stats:{products:productsSynced,orders:ordersSynced,customers:customersSynced},finished_at:new Date().toISOString()});
 revalidatePath('/fr/app/stores');revalidatePath('/en/app/stores');revalidatePath('/fr/app/products');revalidatePath('/en/app/products');revalidatePath('/fr/app/orders');revalidatePath('/en/app/orders');revalidatePath('/fr/app/customers');revalidatePath('/en/app/customers');
 return {productsSynced,ordersSynced,customersSynced,complete:productsComplete&&ordersComplete};
}
