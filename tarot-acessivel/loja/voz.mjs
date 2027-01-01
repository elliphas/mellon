// Loja do Ânima: a pergunta em áudio, pelo Telegram. É um caminho a mais: quem não tem Telegram faz tudo pela página, por escrito.
//
// Regras:
//   Até 2 minutos. O bot diz a duração e o saldo e pergunta antes. Nada é reservado nem mostrado a ninguém até tocar em Enviar.
//   Enviado, vira um pedido igual aos outros: créditos reservados, aceitar ou recusar, gasto só na publicação.
//   Se forem duas perguntas, quem atende pede, e só a pessoa autoriza reservar o preço de mais uma. No bot ou na página.
//   Sem transcrição. Quem atende pode anotar a pergunta em uma linha, para o histórico.
//   Aqui quem fala é consulente: tudo confere se o pedido é dele.
import { seloFechar, seloFecharBytes, seloSorte } from './dados-gerados.mjs';
import { HORA, Problema, creditos, saldoDe, texto } from './contas.mjs';
import { cheia, precoPara } from './mais.mjs';
import { dizer, avisoPedido, curto, duracao } from './bot.mjs';

export const MAX_VOZ = 120;
const donoDoChat = async (loja, chat) => (await loja.lista('c:')).find((c) => c.tg === chat) || null;

/** Mensagem de alguém que não é quem atende. Devolve verdadeiro se era assunto daqui. */
export async function vozDoCliente(loja, chat, m) {
  const v = m.voice || m.audio;
  if (!v) return false;
  const c = await donoDoChat(loja, chat);
  if (!c) return false;
  loja.frear('vz:' + chat, 10, 60000);
  const dur = Math.max(0, Math.ceil(Number(v.duration) || 0));
  if (dur > MAX_VOZ) throw new Problema('O áudio tem ' + duracao(dur) + '. O limite é 2 minutos. Grave de novo, mais curto, ou escreva a pergunta na sua página. Nada foi gasto.');
  if (!dur || (v.file_size || 0) > 20 * 1048576) throw new Problema('Não consegui ler esse áudio. Mande como mensagem de voz, com até 2 minutos. Nada foi gasto.');
  const s = await servicoDeVoz(loja, c), tem = saldoDe(await loja.emDia(c.id)).disponivel, antes = 'Seu áudio tem ' + duracao(dur) + '. Você tem ' + creditos(tem) + '. ';
  const preco = precoPara(c, s, await loja.cfg());
  if (tem < preco) throw new Problema(antes + 'Uma pergunta custa ' + preco + '. Compre créditos na sua página e mande o áudio de novo. Nada foi gasto.');
  const id = seloSorte(6);
  await loja.st.put('vz:' + id, { cid: c.id, arq: v.file_id, voz: !!m.voice, dur, servico: s.id, preco, ate: loja.agora() + 6 * HORA });
  await dizer(loja, chat, antes + (preco ? 'Enviar como 1 pergunta, por ' + creditos(preco) + '?' : 'Enviar como 1 pergunta, sem custo?'), [[['Enviar', 'vze:' + id], ['Apagar', 'vza:' + id]]]);
  return true;
}
async function servicoDeVoz(loja, c) {
  const cfg = await loja.exigirAberta();
  if (!c.aceite) throw new Problema('Antes, abra a sua página e aceite o uso dos dados.');
  if (c.bloqueado) throw new Problema('Não é possível pedir agora. Fale com quem atende.');
  const s = cfg.servicos.find((x) => x.ativo && x.tipo === 'pergunta');
  if (!s) throw new Problema('A loja não está recebendo perguntas agora.');
  if (await cheia(loja, cfg)) throw new Problema('Os pedidos de hoje já se esgotaram. Amanhã abre de novo. Nada foi gasto.');
  return s;
}

/** Botão tocado por consulente. Devolve o trabalho demorado, se houver. */
export async function botaoDoCliente(loja, chat, cb) {
  const [acao, id] = String(cb.data || '').split(':'), c = await donoDoChat(loja, chat);
  await loja.saida('chat', 'answerCallbackQuery', { callback_query_id: cb.id }, chat);
  if (!c || !/^[a-f0-9]{12}$/.test(id || '')) return null;
  loja.frear('vb:' + chat, 30, 60000);
  if (acao === 'vza' || acao === 'vze') {
    const v = await loja.st.get('vz:' + id);
    if (!v || v.cid !== c.id || v.ate < loja.agora()) { await dizer(loja, chat, (await loja.st.get('x:' + id)) ? 'Essa pergunta já foi enviada.' : 'Esse áudio não está mais aqui. Se quiser, mande de novo.'); return null; }
    if (acao === 'vza') { await loja.st.delete('vz:' + id); await dizer(loja, chat, 'Áudio apagado daqui. Nada foi gasto. Se quiser, apague também a mensagem na conversa.'); return null; }
    return enviar(loja, chat, c, id, v);
  }
  if (acao === 'd2s' || acao === 'd2n') { await dizer(loja, chat, await decidirDuas(loja, c, id, acao === 'd2s')); return null; }
  return null;
}
async function enviar(loja, chat, c, id, v) {
  const d = await loja.dono(), o = { pergunta: '', audio: v.dur };
  const p = await loja.pedir(c, id, { servico: v.servico, preco: v.preco, dono: d.pub, cif: await seloFechar(d.pub, o), copia: await seloFechar(c.pub, o) }, { dur: v.dur });
  await loja.st.delete('vz:' + id);
  const a = avisoPedido(await loja.achar('p', id), c);
  await loja.saida('dono', v.voz ? 'sendVoice' : 'sendAudio', { [v.voz ? 'voice' : 'audio']: v.arq, caption: a.texto.slice(0, 1000), reply_markup: teclado(a.botoes) });
  await dizer(loja, chat, 'Pergunta enviada. ' + (p.servico.preco ? creditos(p.servico.preco) + (p.servico.preco === 1 ? ' reservado, e só é gasto' : ' reservados, e só são gastos') + ' quando a resposta chegar. ' : '') + 'A resposta sai na sua página, e eu aviso aqui.');
  // uma cópia fechada para o Ânima de quem atende. Se falhar, o áudio continua na conversa com o bot
  return async () => {
    const bytes = await seloFecharBytes(d.pub, await loja.baixarTelegram(v.arq));
    await loja.so(() => loja.guardarAudio(id, bytes));
  };
}
const teclado = (b) => ({ inline_keyboard: b.map((l) => l.map(([text, callback_data]) => ({ text, callback_data }))) });

/** Quem atende diz que são duas perguntas: a pessoa é que decide. */
export async function pedirDuas(loja, { id }) {
  const p = await loja.achar('p', id), c = await loja.cliente(p.cid), n = p.servico.preco;
  if (!p.voz) throw new Problema('Só vale para pergunta em áudio.');
  if (!loja.aberta(p, 'p')) throw new Problema('Este pedido não está mais aberto.', 409);
  if (p.duas) return { pediu: 'Já pedi. ' + c.nome + ' ainda não respondeu.', sim: c.nome + ' já autorizou as duas.', nao: c.nome + ' já disse que quer só uma.' }[p.duas];
  p.duas = 'pediu'; p.precoDuas = (p.cheio === undefined ? n : p.cheio); await loja.gravar('p', p);
  const m = p.precoDuas;
  if (c.tg) await loja.avisar(c.id, 'Quem atende ouviu o seu áudio e entendeu duas perguntas. Para responder às duas, ' + (m ? 'são mais ' + creditos(m) + '. Você tem ' + saldoDe(await loja.emDia(c.id)).disponivel + '.' : 'não há custo a mais.') + ' Autoriza? Se não, vem a resposta de uma só.', [[['Autorizar', 'd2s:' + id], ['Só uma', 'd2n:' + id]]]);
  return 'Pedi a ' + c.nome + ' autorização para mais ' + (m ? creditos(m) : 'uma, sem custo') + '. Aviso quando responder.' + (c.tg ? '' : ' A pessoa não recebe avisos no Telegram: vê o pedido na página.');
}
export async function decidirDuas(loja, c, id, sim) {
  const p = await loja.achar('p', id);
  if (p.cid !== c.id || !p.duas) throw new Problema('Não há nada aqui.', 404);
  if (p.duas !== 'pediu') return p.duas === 'sim' ? 'Você já autorizou as duas perguntas.' : 'Você já escolheu só uma.';
  if (!loja.aberta(p, 'p')) throw new Problema('Este pedido já foi fechado. Nada mudou.', 409);
  const n = p.precoDuas;
  if (!sim) { p.duas = 'nao'; await loja.gravar('p', p); await loja.avisar('dono', c.nome + ' quer só uma pergunta no pedido ' + curto(id) + '.', avisoPedido(p, c).botoes); return 'Certo. Vem a resposta de uma pergunta só. Nada a mais foi reservado.'; }
  const l = await loja.emDia(c.id), tem = saldoDe(l).disponivel;
  if (tem < n) throw new Problema('Faltam ' + creditos(n - tem) + '. Compre créditos na sua página e autorize de novo.', 402);
  p.duas = 'sim'; p.servico = Object.assign({}, p.servico, { preco: p.servico.preco + n, nome: p.servico.nome + ', duas' });
  await loja.gravar('p', p, loja.lancar(l, c.id, 'reserva2-' + id, { tipo: 'reserva', d: -n || 0, r: n, texto: 'segunda pergunta do áudio' }));
  await loja.avisar('dono', c.nome + ' autorizou as duas perguntas do pedido ' + curto(id) + '. ' + creditos(p.servico.preco) + ' reservados.', avisoPedido(p, c).botoes);
  return 'Autorizado: duas perguntas.' + (n ? ' Mais ' + creditos(n) + (n === 1 ? ' reservado.' : ' reservados.') : '');
}
/** A pergunta em uma linha, para o histórico dos dois lados. */
export async function anotar(loja, { id, texto: t }) {
  const p = await loja.achar('p', id), c = await loja.cliente(p.cid), linha = texto(t, 1000).replace(/\s+/g, ' ').slice(0, 200), pub = (await loja.dono()).pub;
  if (!linha) throw new Problema('Escreva a pergunta em uma linha.');
  p.nota = { dono: await seloFechar(pub, { texto: linha }), cliente: await seloFechar(c.pub, { texto: linha }) };
  await loja.gravar('p', p);
  return 'Pergunta anotada no pedido ' + curto(id) + '. Aparece no histórico de ' + c.nome + ' e no Ânima.';
}
