import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { decryptSecret,encryptSecret } from '@/lib/crypto';

type TokenBundle={access_token:string;refresh_token:string;expires_at:number;refresh_expires_at?:number;scope:string};
const shopDomain=(shop:string)=>/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(shop);
const apiVersion=()=>process.env.SHOPIFY_API_VERSION||'2026-07';

export async function getShopifyToken(storeId:string,workspaceId:string):Promise<{shop:string;token:string}>{
 const admin=createAdminClient();
 const {data:store}=await admin.from('stores').select('domain,external_id').eq('id',storeId).eq('workspace_id',workspaceId).eq('platform','shopify').single();
 if(!store)throw new Error('Boutique Shopify introuvable.');
 const shop=String(store.domain||store.external_id||'');
 if(!shopDomain(shop))throw new Error('Domaine Shopify invalide.');
 const {data:connection}=await admin.from('store_connections').select('credentials_encrypted,scopes').eq('store_id',storeId).single();
 if(!connection?.credentials_encrypted)throw new Error('Connexion Shopify manquante.');
 let bundle:TokenBundle;
 try{bundle=JSON.parse(decryptSecret(connection.credentials_encrypted)) as TokenBundle;}catch{throw new Error('Jeton Shopify illisible. Reconnectez la boutique.');}
 if(!bundle.access_token)throw new Error('Jeton Shopify absent. Reconnectez la boutique.');
 if(bundle.expires_at>Date.now()+60_000)return {shop,token:bundle.access_token};
 if(!bundle.refresh_token)throw new Error('Jeton Shopify expiré. Reconnectez la boutique.');
 const clientId=process.env.SHOPIFY_API_KEY,clientSecret=process.env.SHOPIFY_API_SECRET;
 if(!clientId||!clientSecret)throw new Error('Configuration Shopify manquante.');
 const response=await fetch(`https://${shop}/admin/oauth/access_token`,{
  method:'POST',headers:{'Content-Type':'application/x-www-form-urlencoded',Accept:'application/json'},
  body:new URLSearchParams({client_id:clientId,client_secret:clientSecret,grant_type:'refresh_token',refresh_token:bundle.refresh_token}),
  signal:AbortSignal.timeout(15000),cache:'no-store'
 });
 if(response.status===401)throw new Error('Jeton de renouvellement Shopify expiré ou révoqué. Reconnectez la boutique.');
 if(!response.ok)throw new Error(`Renouvellement Shopify impossible (${response.status}).`);
 const refreshed=await response.json() as any;
 if(!refreshed.access_token||!refreshed.refresh_token||!Number(refreshed.expires_in))throw new Error('Réponse de renouvellement Shopify incomplète.');
 bundle={access_token:refreshed.access_token,refresh_token:refreshed.refresh_token,expires_at:Date.now()+Number(refreshed.expires_in)*1000,refresh_expires_at:refreshed.refresh_token_expires_in?Date.now()+Number(refreshed.refresh_token_expires_in)*1000:bundle.refresh_expires_at,scope:String(refreshed.scope??bundle.scope)};
 const {error}=await admin.from('store_connections').update({credentials_encrypted:encryptSecret(JSON.stringify(bundle)),token_expires_at:new Date(bundle.expires_at).toISOString(),scopes:bundle.scope.split(',').filter(Boolean),updated_at:new Date().toISOString()}).eq('store_id',storeId);
 if(error)throw error;
 return {shop,token:bundle.access_token};
}

export async function shopifyGraphql<T>(shop:string,token:string,query:string,variables:Record<string,unknown>={}):Promise<T>{
 const response=await fetch(`https://${shop}/admin/api/${apiVersion()}/graphql.json`,{
  method:'POST',headers:{'Content-Type':'application/json','X-Shopify-Access-Token':token,Accept:'application/json'},
  body:JSON.stringify({query,variables}),signal:AbortSignal.timeout(30000),cache:'no-store'
 });
 if(!response.ok)throw new Error(`Shopify API HTTP ${response.status}.`);
 const json=await response.json() as {data?:T;errors?:Array<{message?:string}>};
 if(json.errors?.length)throw new Error(json.errors.map(e=>e.message||'GraphQL error').join('; ').slice(0,800));
 if(!json.data)throw new Error('Réponse Shopify vide.');
 return json.data;
}
export {shopDomain};
