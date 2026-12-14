// Recebe os avisos de pagamento do Asaas e repassa para o script do Google (planilha de controle).
// O Asaas exige resposta HTTP 200 em até 10 s e não segue redirecionamentos — por isso este
// receptor fica aqui na Vercel. O token do Asaas é conferido no script do Google (nada de segredo aqui).
const ENDPOINT = 'https://script.google.com/macros/s/AKfycbyi9OkzuqHJ5NsLBtOaC8-NTS1B18OLM2O9ND3SWrlQPILJpYQ2jAQ2MBlKvG2q4Q3l/exec';

// Depois que o script do Google aceitou o aviso (token do Asaas conferido), avisa também o CRM da Viva+:
// o cartão do cliente vai para "Pago · liberar acesso". A chave interna fica na variável CRM_VIVA_CHAVE
// da Vercel (nada de segredo aqui). Se falhar, só registra no log: a resposta ao Asaas não muda.
const CRM_URL = process.env.CRM_VIVA_URL || 'https://kdvydcfpgbqwzpeqbpvb.supabase.co/functions/v1/viva-pagamento';
async function avisarCrm(evento, ms) {
  const chave = process.env.CRM_VIVA_CHAVE;
  if (!chave || ms < 800) return;
  const ctrl = new AbortController();
  const limite = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(CRM_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-viva-key': chave },
      body: JSON.stringify({ evento }),
      signal: ctrl.signal
    });
    if (!r.ok) console.error('CRM Viva+: resposta ' + r.status);
  } catch (e) {
    console.error('CRM Viva+: nao foi possivel avisar');
  } finally {
    clearTimeout(limite);
  }
}

// Pagamento confirmado: o script do Google devolve um código de uso único (bv) e este receptor toca a função de boas-vindas do CRM,
// que busca os titulares de volta no script e agenda os modelos no WhatsApp. Sem segredo aqui; se falhar, só registra no log.
const BV_URL = 'https://kdvydcfpgbqwzpeqbpvb.supabase.co/functions/v1/viva-boasvindas';
async function tocarBoasVindas(bv, ms) {
  if (!bv || !/^VB[0-9]{6}-[A-Z0-9]{3,6}$/.test(String(bv.protocolo || '')) || !/^[0-9a-f]{32}$/.test(String(bv.nonce || '')) || ms < 800) return;
  const ctrl = new AbortController();
  const limite = setTimeout(() => ctrl.abort(), ms);
  try {
    const r = await fetch(BV_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ acao: 'avisar', protocolo: bv.protocolo, nonce: bv.nonce }),
      signal: ctrl.signal
    });
    if (!r.ok) console.error('Boas-vindas Viva+: resposta ' + r.status);
  } catch (e) {
    console.error('Boas-vindas Viva+: nao foi possivel avisar');
  } finally {
    clearTimeout(limite);
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return res.status(200).json({ ok: true, servico: 'Viva+ webhook Asaas' });

  const token = String(req.headers['asaas-access-token'] || '');
  if (!token) return res.status(401).json({ ok: false });

  let evento = req.body;
  if (typeof evento === 'string') { try { evento = JSON.parse(evento); } catch (e) { evento = null; } }
  if (!evento || !evento.event) return res.status(400).json({ ok: false });

  const inicio = Date.now();
  const ctrl = new AbortController();
  const limite = setTimeout(() => ctrl.abort(), 8500);
  try {
    const r = await fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ asaasWebhook: true, token, evento }),
      redirect: 'follow',
      signal: ctrl.signal
    });
    const j = await r.json().catch(() => null);
    if (j && j.ok) {
      const resta = 9500 - (Date.now() - inicio);
      await Promise.all([avisarCrm(evento, Math.min(4000, resta)), tocarBoasVindas(j.bv, Math.min(3000, resta))]);
      return res.status(200).json({ ok: true });
    }
    if (j && j.erro === 'token') return res.status(401).json({ ok: false });
    return res.status(500).json({ ok: false });   // o Asaas tenta de novo depois
  } catch (e) {
    return res.status(500).json({ ok: false });
  } finally {
    clearTimeout(limite);
  }
};
