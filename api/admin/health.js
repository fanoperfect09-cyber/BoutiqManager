export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET') return res.status(405).json({error:'Method not allowed'});
 return res.status(501).json({error:'Console administrateur non activée : ajouter une vérification de rôle côté serveur avant toute action privilégiée.'});
}
