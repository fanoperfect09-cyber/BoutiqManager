export default async function handler(req,res){
 if(req.method!=='POST') return res.status(405).json({error:'Method not allowed'});
 return res.status(501).json({error:'Export PDF prêt à être branché sur un moteur serveur. Aucun faux fichier PDF ne sera généré.'});
}
