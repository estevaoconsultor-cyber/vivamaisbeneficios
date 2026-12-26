// Viva+ · de onde a pessoa veio (26/12/2026)
// Guarda no CRM a origem do clique (anúncio, campanha, Google, acesso direto) e põe um código curto na mensagem do WhatsApp
// que os botões do site abrem: "(ref. ABC123)". É por esse código que o cartão do CRM mostra a campanha de quem chamou no WhatsApp.
// Não envia nome, telefone nem o que a pessoa digitou. Se falhar, o botão funciona do mesmo jeito.
(function(){
  var URL_RPC = 'https://kdvydcfpgbqwzpeqbpvb.supabase.co/rest/v1/rpc/', KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImtkdnlkY2ZwZ2Jxd3pwZXFicHZiIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODYyMzc4NjgsImV4cCI6MjEwMTgxMzg2OH0.vpcY3MEhkIEyYJLIpDcSqvYTd-9_aKnSmYSM0aOG5hQ';
  function chamar(nome, corpo){
    return fetch(URL_RPC + nome, { method: 'POST', keepalive: true, credentials: 'omit', headers: { apikey: KEY, Authorization: 'Bearer ' + KEY, 'Content-Type': 'application/json' }, body: JSON.stringify({ p: corpo }) })
      .then(function(r){ return r.ok ? r.json() : null; });
  }
  function ler(){
    var o = {};
    try {
      new URLSearchParams(location.search).forEach(function(v, k){
        k = k.toLowerCase();
        if(v && /^(utm_(source|medium|campaign|content|term)|gclid|gbraid|wbraid|fbclid|ttclid|msclkid)$/.test(k)) o[k] = String(v).replace(/[^A-Za-z0-9_. \-À-ÿ]/g, '').slice(0, 100);
      });
      if(Object.keys(o).length){ sessionStorage.setItem('vivaOrigem', JSON.stringify(o)); return o; }
      var s = JSON.parse(sessionStorage.getItem('vivaOrigem') || 'null');
      if(s && typeof s === 'object') return s;
      var h = document.referrer ? new URL(document.referrer).hostname.replace(/^www\./, '') : '';
      if(h && h !== location.hostname.replace(/^www\./, '')) o.ref = h.slice(0, 80);
    } catch(e){}
    return o;
  }
  var ORIGEM = ler(), cod = '', guardado = {};
  function pagina(){ var p = location.pathname; return /teste-gratis/.test(p) ? 'página do teste grátis' : /empresas/.test(p) ? 'página de empresas' : /oferta/.test(p) ? 'página de oferta' : /comprar/.test(p) ? '' : 'site'; }
  function codigo(){
    if(cod) return cod;
    var abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', b = new Uint8Array(6), i;
    try { crypto.getRandomValues(b); } catch(e){ for(i = 0; i < 6; i++) b[i] = Math.floor(Math.random() * 256); }
    for(i = 0; i < 6; i++) cod += abc.charAt(b[i] % 32);
    return cod;
  }
  function guardar(c, origem){
    if(guardado[c]) return; guardado[c] = 1;
    try { chamar('viva_origem_guardar', { codigo: c, pagina: pagina(), origem: origem || ORIGEM }).catch(function(){}); } catch(e){}
  }
  window.vivaOrigem = { ler: function(){ return ORIGEM; }, guardar: guardar, chamar: chamar };
  document.addEventListener('click', function(e){
    try {
      var a = e.target && e.target.closest ? e.target.closest('a[href*="wa.me/"]') : null; if(!a) return;
      var u = new URL(a.href), t = u.searchParams.get('text') || '';
      if(!t || /\(ref\. [A-Z0-9]{6}\)/.test(t) || /sou\s+cliente/i.test(t)) return;      // cliente que chama o atendimento não é lead
      var c = codigo();
      a.href = u.origin + u.pathname + '?text=' + encodeURIComponent(t + ' (ref. ' + c + ')');
      guardar(c);
    } catch(err){}
  }, true);
})();
