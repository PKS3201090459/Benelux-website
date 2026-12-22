// Счётчик QR-аналитики Benelux IT. Содержимое полей форм не читает.
// Считает только посетителей, пришедших по QR-коду. Цели берёт из track() в JS/analytics.js.
// Адрес приёма данных — в атрибуте data-api тега script; он же должен быть в connect-src в vercel.json.
(function(){
  var me=document.currentScript,api=me.dataset.api||me.src.replace(/\/t\.js.*$/,'')+'/e',DAY=864e5,K='bqr';
  var get=function(s,k){try{return JSON.parse(s.getItem(k))}catch(e){return null}},set=function(s,k,v){try{s.setItem(k,JSON.stringify(v))}catch(e){}};
  var L=null,T=null;try{L=localStorage;T=sessionStorage}catch(e){}
  var u=new URL(location.href),id=u.searchParams.get(K),mem;
  if(id){ // метку убираем из адреса, чтобы пересланная ссылка не считалась тем же визитом
    u.searchParams.delete(K);history.replaceState(history.state,'',u.pathname+u.search+u.hash);
    if(L)set(L,K,{s:id,at:Date.now()});mem={s:id,t:0,p:0,d:0}}
  else{mem=T&&get(T,K);var old=L&&get(L,K);if(!mem&&(!old||Date.now()-old.at>30*DAY))return;if(!mem)mem={s:old.s,late:1}}
  function send(b,n){b.s=mem.s;fetch(api,{method:'POST',body:JSON.stringify(b),keepalive:true,headers:{'content-type':'text/plain'}}).then(function(r){if((r.status===409||r.status===503)&&n>0)setTimeout(function(){send(b,n-1)},1500)},function(){if(n>0)setTimeout(function(){send(b,n-1)},3000)})}
  var uuid=function(){return crypto.randomUUID?crypto.randomUUID():'10000000-1000-4000-8000-100000000000'.replace(/[018]/g,function(c){return(+c^crypto.getRandomValues(new Uint8Array(1))[0]&15>>+c/4).toString(16)})};
  var goal=function(g){send({g:g,k:uuid()},4)};
  // Заявки: сайт сам вызывает track('lead_submit') после ответа сервера
  function hook(){var f=window.track;if(!f||f.bqr)return;var w=function(n,p){if(n==='lead_submit')goal(p&&p.source==='calc'?'calc':'lead');return f.apply(this,arguments)};w.bqr=1;window.track=w}
  hook();document.addEventListener('DOMContentLoaded',hook);
  document.addEventListener('click',function(e){var a=e.target.closest&&e.target.closest('a[href]');if(!a)return;var h=a.href;
    if(/^https:\/\/(wa\.me|api\.whatsapp\.com)\//.test(h))goal('wa');else if(/^tel:/.test(h))goal('call');else if(/^https:\/\/(www\.)?(t\.me|instagram\.com)\//.test(h))goal('soc')},true);
  if(mem.late)return; // вернулся позже сам: засчитываем только действия, не время
  mem.p++;var last=-1,save=function(){if(T)set(T,K,mem)},beat=function(){if(mem.t===last)return;last=mem.t;save();send({t:mem.t,p:mem.p,d:mem.d},2)};
  var depth=function(){var h=document.documentElement.scrollHeight;if(h)mem.d=Math.max(mem.d,Math.min(100,Math.round((scrollY+innerHeight)/h*100)))};
  addEventListener('scroll',depth,{passive:true});save();send({t:mem.t,p:mem.p,d:mem.d},4);
  setInterval(function(){if(!document.hidden){depth();mem.t++;if(mem.t%15===0||mem.t===10)beat()}},1000);
  document.addEventListener('visibilitychange',function(){if(document.hidden)beat()});addEventListener('pagehide',beat);
})();
