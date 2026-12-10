import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { hashToken } from '@/lib/crypto';
import { clientIp,rateLimit } from '@/lib/api';

export const runtime='nodejs';
export async function GET(_request:Request,{params}:{params:Promise<{token:string}>}){
 const {token}=await params;
 try{await rateLimit(`public-download:${clientIp(_request)??'unknown'}`,60,60);}catch{return NextResponse.json({error:'Trop de tentatives. Réessayez plus tard.'},{status:429});}
 if(!token||token.length<30||token.length>200)return NextResponse.json({error:'Lien invalide.'},{status:404});
 const admin=createAdminClient();
 const {data,error}=await admin.rpc('consume_download_link',{p_token_hash:hashToken(token)});
 if(error)return NextResponse.json({error:'Service de téléchargement indisponible.'},{status:503});
 const file=Array.isArray(data)?data[0]:data;
 if(!file?.storage_path)return NextResponse.json({error:'Lien expiré, invalide ou quota de téléchargements atteint.'},{status:410});
 const {data:signed,error:signError}=await admin.storage.from('files').createSignedUrl(file.storage_path,60,{download:file.file_name||true});
 if(signError||!signed?.signedUrl)return NextResponse.json({error:'Fichier indisponible.'},{status:404});
 return NextResponse.redirect(signed.signedUrl,302);
}
