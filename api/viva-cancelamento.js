// Aviso de cancelamento/desistência pedido pelo cliente no site ou no app da Viva+ → CRM da Viva+
// (o cartão do cliente vai para "Solicitado cancelamento").
// Quem chama é o script do Google, no momento do pedido, com o protocolo e um código de uso único.
// Antes de repassar, este receptor confere o código de volta no script do Google: sem essa conferência, nada vai ao CRM.
// A chave interna do CRM fica na variável CRM_VIVA_CHAVE da Vercel (nada de segredo aqui).
const ENDPOINT = 'https://script.google.com/macros/s/AKfycbyi9OkzuqHJ5NsLBtOaC8-NTS1B18OLM2O9ND3SWrlQPILJpYQ2jAQ2MBlKvG2q4Q3l/exec';
const CRM_URL = process.env.CRM_VIVA_URL || 'https://kdvydcfpgbqwzpeqbpvb.supabase.co/functions/v1/viva-pagamento';
const RE_PROTOCOLO = /^[A-Za-z0-9]{2,8}-[A-Za-z0-9]{3,12}$/;
const RE_NONCE = /^[0-9a-f]{32}$/;

async function postar(url, opcoes, ms) {
  const ctrl = new AbortController();
  const limite = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(url, Object.assign({ method: 'POST', signal: ctrl.signal }, opcoes));
    const j = await r.json().catch(() => null);
    return { status: r.status, j };
  } finally {
    clearTimeout(limite);
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(200).json({ ok: true, servico: 'Viva+ aviso de cancelamento' });

  let b = req.body;
  if (typeof b === 'string') { try { b = JSON.parse(b); } catch (e) { b = null; } }
  const protocolo = String((b && b.protocolo) || '');
  const nonce = String((b && b.nonce) || '');
  if (!RE_PROTOCOLO.test(protocolo) || !RE_NONCE.test(nonce)) return res.status(400).json({ ok: false });

  const chave = process.env.CRM_VIVA_CHAVE;
  if (!chave) return res.status(503).json({ ok: false });

  try {
    // 1) confere no script do Google que o pedido existe (o código vale uma vez e por 10 minutos)
    const c = await postar(ENDPOINT, {
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ crmCancelamento: true, protocolo, nonce }),
      redirect: 'follow'
    }, 6500);
    if (!c.j || !c.j.ok || c.j.protocolo !== protocolo) return res.status(403).json({ ok: false });

    // 2) avisa o CRM da Viva+
    const tipo = String(c.j.tipo || 'Cancelamento').slice(0, 60);
    const r = await postar(CRM_URL, {
      headers: { 'Content-Type': 'application/json', 'x-viva-key': chave },
      body: JSON.stringify({ evento: { event: 'VIVA_CANCELAMENTO', payment: { externalReference: protocolo, description: tipo } } })
    }, 3000);
    if (r.status !== 200) console.error('CRM Viva+: resposta ' + r.status);
    return res.status(r.status === 200 ? 200 : 502).json({ ok: !!(r.j && r.j.ok), casou: !!(r.j && r.j.casou) });
  } catch (e) {
    console.error('Viva+ aviso de cancelamento: falha');
    return res.status(502).json({ ok: false });
  }
};
