(function(root){
  'use strict';
  const interests = new Set(['unsure','ceramic','clothes','charms','mystery']);
  const validEmail = value => typeof value === 'string' && value.trim().length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  function normalizePhone(value,country='+20'){
    if(value==null||String(value).trim()==='')return null;
    let phone=String(value).trim().replace(/[٠-٩۰-۹]/g,c=>String('٠١٢٣٤٥٦٧٨٩'.includes(c)?'٠١٢٣٤٥٦٧٨٩'.indexOf(c):'۰۱۲۳۴۵۶۷۸۹'.indexOf(c))).replace(/[\s().-]/g,'');
    if(phone.startsWith('00'))phone='+'+phone.slice(2);
    if(!phone.startsWith('+')){
      if(!['+20','+966','+971','+965','+974','+973','+968'].includes(country))return false;
      phone=country+phone.replace(/^0/,'');
    }
    if(!/^\+[1-9]\d{7,14}$/.test(phone))return false;
    if(phone.startsWith('+20')&&!/^\+201[0125]\d{8}$/.test(phone))return false;
    if(phone.startsWith('+966')&&!/^\+9665\d{8}$/.test(phone))return false;
    if(phone.startsWith('+971')&&!/^\+9715\d{8}$/.test(phone))return false;
    return phone;
  }
  function isConfigured(config){
    if(config?.waitlistEndpoint==='/api/waitlist')return true;
    try { return new URL(config?.waitlistEndpoint).protocol === 'https:'; } catch { return false; }
  }
  function failure(code){const error=new Error(code);error.code=code;return error;}
  async function submit(values,config,{signal,fetcher=root.fetch.bind(root),timeoutMs=12000}={}){
    if(!isConfigured(config))throw failure('NOT_CONFIGURED');
    if(!validEmail(values.email)||!interests.has(values.interest))throw failure('INVALID_INPUT');
    const phone=normalizePhone(values.phone);
    if(phone===false || (values.whatsapp_opt_in===true&&!phone))throw failure('INVALID_PHONE');
    const controller=new AbortController();
    const abort=()=>controller.abort();
    if(signal?.aborted)controller.abort();
    signal?.addEventListener('abort',abort,{once:true});
    const timer=setTimeout(abort,timeoutMs);
    try{
      const response=await fetcher(config.waitlistEndpoint,{
        method:'POST',headers:{'Content-Type':'application/json'},signal:controller.signal,
        body:JSON.stringify({email:values.email.trim().toLowerCase(),interest:values.interest,phone,whatsapp_opt_in:values.whatsapp_opt_in===true,language:values.language==='ar'?'ar':'en',source:['hero','footer','kit','mystery'].includes(values.source)?values.source:'hero',website:values.website||'',consent:true,consent_version:'launch-v1'})
      });
      if(response.status===429)throw failure('RATE_LIMITED');
      if(!response.ok)throw failure('REQUEST_FAILED');
      const result=await response.json();
      if(result.ok!==true)throw failure('REQUEST_FAILED');
      return {ok:true};
    }catch(error){
      if(controller.signal.aborted && !signal?.aborted)throw failure('TIMEOUT');
      throw error;
    }finally{clearTimeout(timer);signal?.removeEventListener('abort',abort);}
  }
  root.FreehandWaitlistClient={validEmail,normalizePhone,isConfigured,submit};
})(globalThis);
