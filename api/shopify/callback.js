import crypto from 'node:crypto';
function safeEqual(a,b){const x=Buffer.from(a||'');const y=Buffer.from(b||'');return x.length===y.length&&crypto.timingSafeEqual(x,y)}
export default async function handler(req,res){
 const q={...req.query}; const hmac=q.hmac; delete q.hmac; delete q.signature;
 const message=Object.keys(q).sort().map(k=>`${k}=${Array.isArray(q[k])?q[k].join(','):q[k]}`).join('&');
 const digest=crypto.createHmac('sha256',process.env.SHOPIFY_CLIENT_SECRET||'').update(message).digest('hex');
 const cookies=Object.fromEntries((req.headers.cookie||'').split(';').map(x=>x.trim().split('=')));
 if(!process.env.SHOPIFY_CLIENT_SECRET||!safeEqual(digest,hmac)||!safeEqual(q.state,cookies.bm_shopify_state)) return res.status(400).send('Validation OAuth Shopify échouée.');
 if(!q.shop||!q.code||!/^([a-z0-9-]+)\.myshopify\.com$/.test(q.shop)) return res.status(400).send('Paramètres OAuth invalides.');
 // The token exchange is intentionally not persisted here until a signed-in workspace is bound server-side.
 const tokenRes=await fetch(`https://${q.shop}/admin/oauth/access_token`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({client_id:process.env.SHOPIFY_CLIENT_ID,client_secret:process.env.SHOPIFY_CLIENT_SECRET,code:q.code})});
 if(!tokenRes.ok) return res.status(502).send('Shopify a refusé l’échange du code OAuth. Réessayez.');
 const token=await tokenRes.json();
 // Never return or log the token. Complete secure workspace binding before enabling sync.
 return res.status(200).send(`Autorisation Shopify obtenue pour ${q.shop}. L’association au compte BOUTIQMANAGER doit être finalisée côté serveur avant toute synchronisation. Fermez cette page et contactez l’administrateur.`);
}
