// Small, scoped motion. Existing artwork and layout remain unchanged.
(function(){
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  const ribbon=document.querySelector('.ticker');
  const toggle=ribbon.querySelector('.ticker-toggle');
  let paused=false;
  function updateRibbon(){
    const off=paused||reduced.matches;
    ribbon.classList.toggle('is-paused',off);
    toggle.setAttribute('aria-pressed',String(off));
    const arabic=document.documentElement.lang==='ar';
    toggle.setAttribute('aria-label',arabic?(off?'تشغيل حركة الشريط':'إيقاف حركة الشريط'):(off?'Play ribbon animation':'Pause ribbon animation'));
    toggle.firstElementChild.textContent=off?'▷':'Ⅱ';
  }
  toggle.addEventListener('click',()=>{paused=!paused;updateRibbon();});
  document.querySelector('#language').addEventListener('click',updateRibbon);
  const targets=document.querySelectorAll('.how-it-works,.section-heading,.kit-card,.manifesto-copy,.moment-card,.mystery-copy,.faq-list,.last-call');
  let revealObserver;
  function setupReveals(){
    revealObserver?.disconnect();
    targets.forEach(el=>el.classList.remove('reveal-pending'));
    if(reduced.matches||!('IntersectionObserver'in window))return;
    revealObserver=new IntersectionObserver(entries=>entries.forEach(entry=>{
      if(entry.isIntersecting){entry.target.classList.remove('reveal-pending');entry.target.classList.add('has-entered');revealObserver.unobserve(entry.target);}
    }),{threshold:0.08});
    targets.forEach(el=>{if(!el.classList.contains('has-entered')){el.classList.add('reveal-pending');revealObserver.observe(el);}});
  }
  // Run illustration loops only while their section is visible.
  if('IntersectionObserver'in window){
    const observer=new IntersectionObserver(entries=>entries.forEach(entry=>entry.target.classList.toggle('motion-in-view',entry.isIntersecting)),{threshold:0.1});
    document.querySelectorAll('.hero-art,.manifesto-art,.mystery-art').forEach(el=>observer.observe(el));
  }
  reduced.addEventListener('change',()=>{updateRibbon();setupReveals();});
  setupReveals();updateRibbon();
  document.addEventListener('visibilitychange',()=>document.body.classList.toggle('motion-hidden',document.hidden));
})();
