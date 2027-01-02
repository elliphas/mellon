// Ânima: o Pix automático da Muse. Carregado depois de conector-muse.js e pagamento.js. No servidor: conector/pix.mjs. Para a Muse ler: conector/MUSE.md.
//
// Desligado de fábrica, e só da Muse. Com ele ligado, a Muse pode mandar a chave Pix de quem atende a uma pessoa consulente, sem o celular por perto.
//   A chave é a que já está em Pagamentos (CFG.pixChave). Não há outro lugar para digitar, e aqui ela não aparece: só o tipo e as duas últimas letras ou números.
//   Ligar, trocar a chave, os serviços ou o limite: sempre com pergunta e com a digital, o rosto ou o PIN do aparelho; sem isso, com a senha da Muse. Só por esta tela: Ligar todas e a lista de funções não ligam, e nada aqui é mandado de novo sozinho.
//   A chave vai cifrada com a senha da caixa. Em MU_CFG.pix fica só um resumo dela, para avisar se a de Pagamentos mudou.
//   Desligar agora fala direto com o conector, sem esperar a fila de envios, e diz se não conseguiu.
'use strict';

const MX_TELA = 'muse-pix', MX_LIMITE = 3, MX_TIPOS = { cpf: 'CPF', cnpj: 'CNPJ', telefone: 'celular', email: 'e-mail', aleatoria: 'chave aleatória' };
let mxVisto = null, mxFazendo = false; // o que o conector disse por último: {ligada, entregas}
/** Os dois números do fim do CPF ou do CNPJ conferem com os outros. */
function mxDocumento(d) {
  const resto = (n, pesos) => { const r = pesos.reduce((s, p, i) => s + p * Number(n[i]), 0) % 11; return r < 2 ? 0 : 11 - r; }, desce = (n) => Array.from({ length: n }, (_, i) => n + 1 - i);
  if (/^(\d)\1+$/.test(d)) return false;
  if (d.length === 11) return resto(d, desce(9)) === Number(d[9]) && resto(d, desce(10)) === Number(d[10]);
  const p = [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; return d.length === 14 && resto(d, p) === Number(d[12]) && resto(d, [6, ...p]) === Number(d[13]);
}
/** A chave de Pagamentos, conferida: {chave, tipo, nome}, ou {falta: o que dizer}. */
function mxChave() {
  const chave = chavePixNormal(), nome = String(CFG.pixNome || '').trim(), t = CFG.pixTipo || 'aleatoria', tipo = t === 'cpf' && chave.length === 14 ? 'cnpj' : t;
  if (!chave) return { falta: 'Falta a sua chave Pix, em Pagamentos.' };
  if (tipo === 'cpf' || tipo === 'cnpj' ? !mxDocumento(chave) : !{ telefone: /^\+55\d{10,11}$/, email: /^[^\s@]+@[^\s@]+$/, aleatoria: /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/ }[tipo].test(chave)) return { falta: 'A chave que está em Pagamentos não parece ser ' + (tipo === 'cpf' || tipo === 'cnpj' ? 'um CPF ou CNPJ certo' : tipo === 'aleatoria' ? 'uma chave aleatória. Confira o tipo' : 'um ' + MX_TIPOS[tipo] + ' certo') + '.' };
  return nome.length < 3 ? { falta: 'Falta o nome de quem recebe, como está no banco, em Pagamentos. A pessoa confere por ele.' } : { chave, tipo, nome };
}
const mxLigada = () => muLigada('pix');
const mxResumo = (c) => fcResumo(muCofre().k + JSON.stringify([c.chave, c.tipo, c.nome]));
const mxServicos = () => $('mx-servicos').value.split('\n').map((s) => s.trim()).filter(Boolean);
const mxDaLoja = () => ((ljEu() && lj.dados && lj.dados.config) || LJ_PADRAO).servicos.filter((s) => s.ativo !== false).map((s) => s.nome);
/** O que ainda impede a Muse de usar, com tudo ligado. */
function mxFaltam() {
  const o = muOpc(), e = muUltimo, l = [];
  if (!o.mandar) l.push('Mandar as fichas autorizadas, na tela da Muse'); else if (!o.nasc) l.push('Com data, hora e lugar de nascimento, na tela da Muse, para as fichas que já existem');
  if (!muLigada('fichas')) l.push('Ler fichas, em O que a Muse pode fazer'); if (!muLigada('editar_ficha')) l.push('Criar e corrigir fichas, em O que a Muse pode fazer, para quem ainda não tem ficha');
  if (!(e && e.aberto_ate > Date.now())) l.push('Destravar, na tela da Muse');
  return l;
}
async function mxDesenhar() {
  const c = muCfg(), pronta = !!muCofre(), m = c.pix, on = pronta && mxLigada(), k = mxChave(), e = muUltimo;
  $('mx-estado').textContent = !muAtiva() ? 'Crie antes a caixa da Muse, em Perfil e ajustes, Assistentes, Muse.' : !pronta ? 'Crie antes a senha da Muse, em Perfil e ajustes, Assistentes, Muse.' : c.pixDevendo ? 'Atenção: desligado aqui, mas o conector não confirmou. Lá pode continuar ligado. Toque em Desligar agora quando houver internet.' : !on ? 'Desligado. A chave Pix não está no conector.'
    : (m && m.ensaio ? 'Ligado em ensaio: a Muse só entrega uma chave de mentira.' : 'Ligado: a Muse pode entregar a sua chave Pix.') + (m ? ' Até ' + m.limite + ' por dia.' : '') + (e && e.aberto_ate > Date.now() ? ' Funciona até ' + fcHora(e.aberto_ate) + ', quando a caixa tranca.' : ' Agora a caixa está trancada, e nada sai até você destravar.') + (mxVisto ? '' : ' Não consegui falar com o conector agora.');
  const f = on ? mxFaltam() : []; $('mx-falta').hidden = !f.length; $('mx-falta').textContent = f.length ? 'Falta ligar: ' + f.join('; ') + '.' : '';
  $('mx-desligar').hidden = !mxLigada() && !c.pixDevendo; $('mx-corpo').hidden = !pronta;
  let t = k.falta || 'É a de Pagamentos: ' + MX_TIPOS[k.tipo] + ' com final ' + k.chave.slice(-2) + ', em nome de ' + k.nome + '.';
  if (on && !k.falta && m && !m.ensaio && m.h !== await mxResumo(k)) t += ' Ela mudou depois de ligar: a Muse ainda entrega a antiga. Toque em Guardar as mudanças.';
  $('mx-chave').textContent = t;
  $('mx-ligar').textContent = on && m && !m.ensaio ? 'Guardar as mudanças' : 'Ligar com a minha chave'; $('mx-ensaio').textContent = on && m && m.ensaio ? 'Guardar as mudanças do ensaio' : 'Ligar em ensaio, com chave de mentira';
  const ul = criarEl('ul'), reg = $('mx-registro'); reg.innerHTML = '';
  for (const x of ((mxVisto && mxVisto.entregas) || []).sort((a, b) => (b.entregue || b.quando) - (a.entregue || a.quando)).slice(0, 60)) { let v; try { v = await cofreDecifrar(muCofre().k, x.cif); } catch (er) { continue; } ul.appendChild(criarEl('li', muDataHora(x.entregue || x.quando) + ': ' + (x.entregue ? 'chave entregue' : 'registrado, sem entrega') + (v.ensaio ? ', em ensaio' : '') + '. ' + v.nome + ', ' + v.servico + '. Pergunta: ' + v.pergunta + (/[.?!]$/.test(v.pergunta) ? '' : '.') + ' Código ' + x.id.slice(-6) + '.')); }
  reg.appendChild(ul.children.length ? ul : criarEl('p', 'Nada ainda.'));
}
/** Pergunta ao conector. Se lá está desligado, aqui também fica. */
async function mxMostrar() {
  try { await muMostrar(); mxVisto = muCofre() ? await muPedir('GET', '/api/pix') : null; } catch (e) { mxVisto = null; }
  if (mxVisto && !mxVisto.ligada && (mxLigada() || muCfg().pixDevendo)) muMudar((c) => { c.ligadas.pix = false; delete c.pixDevendo; });
  if (mxVisto && mxVisto.ligada && !mxLigada()) { await mxDesligar(); mxVisto.ligada = false; } // desligado aqui sem internet: desliga lá
  if (telaAtual === MX_TELA) await mxDesenhar();
}
PREPARAR[MX_TELA] = () => { const m = muCfg().pix; $('mx-limite').value = String((m && m.limite) || MX_LIMITE); $('mx-servicos').value = ((m && m.servicos) || mxDaLoja()).join('\n'); mxDesenhar(); mxMostrar(); };

/** A digital, o rosto ou o PIN do aparelho; sem isso, a senha da Muse, até três vezes. */
async function mxConferir() {
  if (temCofre && typeof A.autenticar === 'function' && cofreInfo().biometria) {
    falar('Confira com a digital, o rosto ou o PIN do aparelho.'); if ((await autenticarDigital()).ok) return true;
    falar('Não deu com a digital. Use a senha da Muse.', true);
  }
  const c = muCofre(), campo = $('dlg-campo');
  for (let i = 0; i < 3; i++) {
    campo.type = 'password'; let s;
    try { s = await perguntar((i ? 'Senha errada. ' : '') + 'Digite a senha da Muse, para confirmar que é você.', { campo: true, rotulo: 'Senha da Muse', sim: 'Confirmar' }); } finally { campo.type = 'text'; campo.value = ''; }
    if (s === null) return false; if (await cofreDerivar(s, c.sal) === c.k) return true;
  }
  return false;
}
async function mxLigar(ensaio) {
  const k = mxChave(), servicos = mxServicos(), limite = Number($('mx-limite').value);
  if (!ensaio && k.falta) return k.falta + ' Nada mudou.'; if (!servicos.length) return 'Escreva pelo menos um serviço, um em cada linha. Nada mudou.';
  const fim = ' Até ' + limite + ' por dia, uma vez por pedido. Serviços: ' + servicos.slice(0, 6).join(', ') + (servicos.length > 6 ? ' e mais ' + (servicos.length - 6) : '') + '.';
  if (!(await perguntar(ensaio ? 'Ligar o Pix automático em ensaio? A Muse passa por todas as travas, e no fim entrega uma chave de mentira, com o aviso de não pagar. A sua chave não sai deste aparelho.' + fim
    : 'Ligar o Pix automático com a sua chave? O que muda: a sua chave Pix, ' + MX_TIPOS[k.tipo] + ' com final ' + k.chave.slice(-2) + ', e o nome ' + k.nome + ' passam a ficar no conector, cifrados com a senha da Muse. A Muse pode mandar a chave no WhatsApp sem perguntar a você, a quem tem ficha completa, pergunta e serviço registrados, e pediu o Pix depois. Quem escreve a ficha e diz que a pessoa pediu é a própria Muse: o conector confere o que ela registrou, não a conversa. O que ela recebe e manda pode ficar guardado com a Meta, e desligar depois não apaga lá nem no celular de quem recebeu.' + fim, { sim: ensaio ? 'Ligar em ensaio' : 'Ligar' }))) return '';
  if (!(await mxConferir())) return 'Não liguei: não consegui confirmar que é você. Nada mudou.';
  if (!(await muGarantir())) return 'A caixa foi zerada. Crie a senha da Muse de novo.'; await muFuncoes();
  const c = muCofre(), vai = ensaio ? { chave: 'ensaio-nao-pague', tipo: 'ensaio', nome: 'Pessoa de Ensaio' } : k;
  let r; try { r = await muPedir('PUT', '/api/pix', { k: c.k, cif: await cofreCifrar(c.k, Object.assign({ servicos, limite, ensaio }, vai)) }); } catch (e) { if (e.status === 404) return 'O conector que está no ar ainda não conhece o Pix automático. É preciso publicar o conector novo. Nada mudou.'; throw e; }
  const h = ensaio ? '' : await mxResumo(k); muMudar((x) => { x.ligadas.pix = true; delete x.pixDevendo; x.fnQuando = r.funcoes.quando; x.pix = { ensaio, h, limite, servicos }; });
  return (ensaio ? 'Ligado em ensaio. A sua chave não saiu daqui.' : 'Pix automático ligado.');
}
/** Vale na hora. Se o conector não responder, diz que lá continua ligado, e a próxima sincronia desliga. */
async function mxDesligar() {
  muMudar((c) => { c.ligadas.pix = false; c.pixDevendo = true; });
  try { const r = await muPedir('DELETE', '/api/pix'); muMudar((c) => { c.fnQuando = r.funcoes.quando; delete c.pixDevendo; }); return 'Desligado agora. A chave foi apagada do conector.'; } catch (e) { muMudar((c) => { c.fnSujo = true; }); return 'Atenção: o conector não respondeu, e lá o Pix automático pode continuar ligado: ' + fcErro(e) + '. Tente de novo quando houver internet. Eu também tento sozinho ao abrir o Ânima.'; }
}
const mxBotao = (id, fazer) => { $(id).onclick = async () => {
  if (mxFazendo) { falar('Ainda estou terminando. Espere.', true); return; } mxFazendo = true; let t = '';
  try { t = await fazer(); } catch (e) { t = 'Não consegui: ' + fcErro(e) + '.'; } finally { mxFazendo = false; }
  await mxMostrar(); if (telaAtual !== MX_TELA) { if (t) falar(t, true); return; }
  const f = id !== 'mx-desligar' && /^(Ligado|Pix automático ligado)/.test(t) ? mxFaltam() : []; if (t) { ($(id).closest('[hidden]') ? $('mx-titulo') : $(id)).focus(); falar(t + (f.length ? ' Falta ligar: ' + f.join('; ') + '.' : ''), true); }
}; };
mxBotao('mx-ligar', () => mxLigar(false)); mxBotao('mx-ensaio', () => mxLigar(true)); mxBotao('mx-desligar', mxDesligar);
$('mx-pagamentos').onclick = () => ir('aj-pagamentos'); $('mx-muse').onclick = () => ir('muse'); $('mu-pix').onclick = () => ir(MX_TELA);
$('mx-atualizar').onclick = async () => { await mxMostrar(); falar(mxVisto ? 'Atualizado.' : 'Não consegui falar com o conector agora.', true); };
