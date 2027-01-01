// Ânima: quanto do servidor da loja já foi usado. As contas são do servidor (loja/uso.mjs); aqui só se mostra. O token de leitura da Cloudflare passa por aqui uma vez e não fica guardado.
'use strict';

const usNum = (n) => Number(n || 0).toLocaleString('pt-BR');
const usTam = (b) => (b < 1048576 ? 'menos de 1 megabyte' : b < 1e9 ? usNum(Math.round(b / 1048576)) + ' megabytes' : (b / 1e9).toFixed(1).replace('.', ',') + ' gigabytes');
const usParte = (v, max) => { const p = v / max * 100; return p < 1 ? 'menos de 1 por cento' : Math.floor(p) + ' por cento'; };
const US_LINK = 'https://dash.cloudflare.com/profile/api-tokens?permissionGroupKeys=' + encodeURIComponent(JSON.stringify([{ key: 'account_analytics', type: 'read' }, { key: 'account_settings', type: 'read' }])) + '&accountId=%2A&zoneId=all&name=' + encodeURIComponent('Ânima, só leitura');
const usLista = (id, l) => $(id).replaceChildren(...l.map((t) => ljEl('li', {}, t)));

function usMostrar(u) {
  const m = u.oficial && u.oficial.medida, L = u.limites, hoje = Math.max(u.hoje, (m && m.pedidos) || 0, (m && m.objetos) || 0), maior = Math.max(hoje / L.pedidos, u.espaco / L.espaco, ((m && m.linhasLidas) || 0) / L.linhasLidas, ((m && m.linhasGravadas) || 0) / L.linhasGravadas) * 100;
  $('us-resumo').textContent = maior >= 95 ? 'Quase no limite: ' + Math.floor(maior) + ' por cento.' : maior >= 80 ? 'Perto do limite: ' + Math.floor(maior) + ' por cento.' : 'Tudo folgado. O mais usado está em ' + usParte(maior, 100) + ' do limite.';
  usLista('us-loja', ['Pedidos à loja hoje: cerca de ' + usNum(u.hoje) + ', ' + usParte(u.hoje, L.pedidos) + ' de ' + usNum(L.pedidos) + '.', 'Espaço ocupado: ' + usTam(u.espaco) + ', ' + usParte(u.espaco, L.espaco) + ' de ' + usTam(L.espaco) + '. De arquivos: ' + usTam(u.arquivos) + '.',
    csPlural(u.clientes, 'consulente', 'consulentes') + ', ' + csPlural(u.pedidos, 'pedido guardado', 'pedidos guardados') + ' e ' + csPlural(u.compras, 'compra', 'compras') + '.']);
  const linha = (k, nome, max) => (m && m[k] !== undefined ? nome + ': ' + usNum(m[k]) + ', ' + usParte(m[k], max) + ' de ' + usNum(max) + '.' : m ? nome + ': a Cloudflare não informou.' : '');
  usLista('us-cf', m ? [linha('pedidos', 'Visitas a todos os servidores hoje', L.pedidos), linha('objetos', 'Pedidos aos dados hoje', L.pedidos), linha('linhasLidas', 'Leituras hoje', L.linhasLidas), linha('linhasGravadas', 'Gravações hoje', L.linhasGravadas)] : []); $('us-cf').hidden = !m;
  $('us-cf-estado').textContent = !u.oficial ? 'Sem token de leitura.' : (u.oficial.erro ? 'Não consegui medir agora: ' + u.oficial.erro + ' ' : m ? 'Medido em ' + ljQuando(m.quando) + '. ' : '') + (u.oficial.vence ? 'O token vence em ' + csData(u.oficial.vence) + '. O bot avisa antes.' : 'O token não tem data para vencer.');
  $('us-token-cx').hidden = !!u.oficial && !u.oficial.erro; $('us-tirar').hidden = !u.oficial; return $('us-resumo').textContent;
}
PREPARAR['loja-uso'] = () => { $('us-resumo').textContent = 'Buscando.'; ljPedir('GET', '/uso').then(usMostrar).catch((e) => { $('us-resumo').textContent = e.message; falar(e.message, true); }); };
$('lj-ir-uso').onclick = () => ir('loja-uso');
$('us-criar').onclick = () => { if (A.abrirNavegador) A.abrirNavegador(US_LINK); else window.open(US_LINK, '_blank', 'noopener'); };
ljTravar('us-atualizar', async () => { falar('Conferindo.'); falar(usMostrar(await ljPedir('GET', '/uso?ja=1')), true); });
ljTravar('us-guardar', async () => {
  const token = $('us-token').value.trim(); if (!token) { $('us-token').focus(); throw new Error('Cole o token de leitura.'); }
  falar('Conferindo com a Cloudflare.'); const u = await ljPedir('PUT', '/uso/token', { token, conta: $('us-conta').value.trim() }); $('us-token').value = $('us-conta').value = ''; usMostrar(u); document.querySelector('#tela-loja-uso h2').focus(); falar('Token guardado no servidor. ' + $('us-resumo').textContent, true);
});
ljTravar('us-tirar', async () => { if (!(await perguntar('Apagar o token do servidor da loja? Para ele deixar de valer de vez, apague também na Cloudflare, em API Tokens.', { sim: 'Apagar' }))) return; usMostrar(await ljPedir('DELETE', '/uso/token')); falar('Token apagado do servidor.'); });
