// Ânima: os endereços dos servidores (link da mesa, loja, conector e TURN). Primeiro arquivo da página: os outros leem window.__servidor... ao carregar.
//   Instalação nova no Android começa sem endereço nenhum. Quem já usava o Ânima continua com os que o aplicativo trazia, até trocar em Meus serviços.
//   No computador e nos testes, valem os que o aplicativo traz, até trocar. No iPhone este arquivo não vai: quem faz isso é iphone/iniciar.js.
//   Ficam em anima.servicos, fora da cópia de segurança (copia.js). { antigo: true }: os que o aplicativo traz.
'use strict';

window.SERVICOS = (() => {
  const CHAVE = 'anima.servicos', TIPOS = { mesa: '__servidorMesa', loja: '__servidorLoja', conector: '__servidorConector', turn: '__turnChamada' };
  const certo = (u) => (/^https:\/\/[^\s]+$/.test(u || '') ? u.replace(/\/+$/, '') : '');
  let s = null; try { s = JSON.parse(localStorage.getItem(CHAVE)); } catch (e) { s = null; }
  if (!s || typeof s !== 'object') {
    // só na primeira abertura: qualquer coisa guardada antes diz que o Ânima já era usado aqui
    const usado = Object.keys(localStorage).some((k) => /^(tarot|anima)\./.test(k)); s = window.Android && !window.Android.pc && !usado ? {} : { antigo: true };
    if (window.Android) localStorage.setItem(CHAVE, JSON.stringify(s));
  }
  if (!s.antigo) Object.entries(TIPOS).forEach(([k, g]) => { if (typeof window[g] !== 'string') window[g] = certo(s[k]); });
  return { ler: () => ({ mesa: SERVIDOR_MESA, loja: SERVIDOR_LOJA, conector: SERVIDOR_CONECTOR, turn: TURN_CHAMADA }), por: async (o) => localStorage.setItem(CHAVE, JSON.stringify(o)) };
})();
