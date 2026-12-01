// Dependency-free request handler; credentials are supplied by the Edge runtime only.
export function createHandler({env,fetcher=fetch,cryptoApi=crypto}){
  const allowed=new Set((env('ALLOWED_ORIGINS')||'').split(',').map(x=>x.trim()).filter(Boolean));
  return async request=>{
    const origin=request.headers.get('origin')||'';
    const headers={'Content-Type':'application/json','Cache-Control':'no-store','Vary':'Origin'};
    const reply=(status,body)=>new Response(JSON.stringify(body),{status,headers});
    if(!allowed.has(origin))return reply(403,{ok:false});
    Object.assign(headers,{'Access-Control-Allow-Origin':origin,'Access-Control-Allow-Methods':'POST, OPTIONS','Access-Control-Allow-Headers':'content-type'});
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers});
    if(request.method!=='POST')return reply(405,{ok:false});
    if(!request.headers.get('content-type')?.startsWith('application/json'))return reply(415,{ok:false});
    let body;
    try{
      const reader=request.body?.getReader();if(!reader)return reply(400,{ok:false});
      let chunks=[],size=0;
      while(true){const {value,done}=await reader.read();if(done)break;size+=value.length;if(size>4096){await reader.cancel();return reply(413,{ok:false});}chunks.push(value);}
      const bytes=new Uint8Array(size);let offset=0;for(const chunk of chunks){bytes.set(chunk,offset);offset+=chunk.length;}
      body=JSON.parse(new TextDecoder().decode(bytes));
    }catch{return reply(400,{ok:false});}
    if(!body||typeof body!=='object')return reply(400,{ok:false});
    if(body.website)return reply(200,{ok:true});
    const email=typeof body.email==='string'?body.email.trim().toLowerCase():'';
    const interest=body.interest||'unsure';
    if(email.length>254||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)||!['unsure','ceramic','clothes','charms','mystery'].includes(interest)||!['en','ar'].includes(body.language)||!['hero','footer','kit','mystery'].includes(body.source)||body.consent!==true||body.consent_version!=='launch-v1')return reply(400,{ok:false});
    const phone=body.phone==null||body.phone===''?null:body.phone;
    if(phone!==null&&(typeof phone!=='string'||!/^\+[1-9]\d{7,14}$/.test(phone)))return reply(400,{ok:false});
    if(body.whatsapp_opt_in!==undefined&&typeof body.whatsapp_opt_in!=='boolean')return reply(400,{ok:false});
    if(body.whatsapp_opt_in===true&&!phone)return reply(400,{ok:false});
    const url=env('SUPABASE_URL'),key=env('SUPABASE_SERVICE_ROLE_KEY'),salt=env('WAITLIST_RATE_SALT');
    if(!url||!key||!salt)return reply(503,{ok:false});
    // The gateway should supply x-real-ip; email is the fallback if it does not.
    // Only a salted digest is retained, never the IP address itself.
    const identity=request.headers.get('x-real-ip')||email;
    const hash=await cryptoApi.subtle.digest('SHA-256',new TextEncoder().encode(salt+':'+identity));
    const fingerprint=Array.from(new Uint8Array(hash),x=>x.toString(16).padStart(2,'0')).join('');
    try{
      const response=await fetcher(url.replace(/\/$/,'')+'/rest/v1/rpc/register_freehand_interest',{
        method:'POST',headers:{'Content-Type':'application/json','apikey':key,'Authorization':'Bearer '+key},
        body:JSON.stringify({p_email:email,p_interest:interest,p_language:body.language,p_source:body.source,p_fingerprint:fingerprint,p_phone:phone,p_whatsapp_opt_in:body.whatsapp_opt_in===true}),signal:AbortSignal.timeout(8000)
      });
      if(!response.ok)return reply(503,{ok:false});
      const accepted=await response.json();
      if(accepted===false)return reply(429,{ok:false});
      if(accepted!==true)return reply(503,{ok:false});
      // Same response for a new email and an existing email: no list enumeration.
      return reply(200,{ok:true});
    }catch{return reply(503,{ok:false});}
  };
}
