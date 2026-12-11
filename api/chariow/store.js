export default async function handler(req,res){
 if(req.method!=='GET') return res.status(405).json({error:'Method not allowed'});
 const key=process.env.CHARIOW_API_KEY;
 if(!key) return res.status(503).json({error:'Chariow API non configurée. Ajoutez CHARIOW_API_KEY dans Vercel.'});
 try { const r=await fetch('https://api.chariow.com/v1/store',{headers:{Authorization:`Bearer ${key}`,Accept:'application/json'}}); const body=await r.json(); return res.status(r.status).json(body); }
 catch(e){ return res.status(502).json({error:'Service Chariow temporairement indisponible'}); }
}
