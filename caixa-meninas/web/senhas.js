// Cofre de senhas: a página só mostra se ele existe e se a cópia está em dia, e abre a tela do Android (Senhas.java). Nenhuma senha passa por aqui.
'use strict';
TELAS.senhas = async () => {
  const s = await pedir('senhasEstado'), titulo = el('h2', {}, 'Cofre de senhas');
  const abrir = async () => {
    const e = getComputedStyle(document.documentElement), cores = {};
    // o Android só entende a cor com 6 números
    for (const k of ['fundo', 'cartao', 'borda', 'texto', 'suave', 'destaque', 'sobre', 'perigo', 'campo']) { const v = e.getPropertyValue('--' + k).trim(); cores[k] = v.length === 4 ? '#' + [...v.slice(1)].map((x) => x + x).join('') : v; }
    const t = document.documentElement.dataset.tema; await tentar(() => pedir('senhasAbrir', { cores, claro: t === 'claro' || (t === 'auto' && matchMedia('(prefers-color-scheme: light)').matches) }));
  };
  return [titulo, el('p', { cls: 'cartao resumo', id: 'se-estado' }, !s.existe ? 'Ainda não há cofre neste celular.' : !s.copiou ? 'Criado, mas sem cópia de segurança. Faça uma: sem ela, trocar de celular ou de digital perde as senhas.' : 'Última cópia de segurança ' + ha(s.copiou) + '.' + (s.atrasada ? ' Há mudanças depois dela: faça outra.' : '')),
    botao(s.existe ? 'Abrir o cofre, com a digital' : 'Criar ou trazer o cofre', abrir, 'principal larga'),
    el('div', { cls: 'cartao' }, el('h3', {}, 'Como funciona'), el('p', {}, 'Guarde o nome, a senha e uma observação de cada coisa. Para usar, busque pelo nome e toque em copiar, ouvir ou mostrar. O app só fala uma senha se você pedir.'), el('p', {}, 'O cofre abre numa tela separada, cifrada neste celular, e só com a digital: o PIN não serve. Sair dela tranca. Nada vai para a internet, para a caixa nem para as assistentes.')),
    el('div', { cls: 'cartao' }, el('h3', {}, 'Cópia de segurança'), el('p', {}, 'É um arquivo cifrado, que você guarda onde quiser, mais um código de 8 palavras, que aparece uma vez. Com os dois, as senhas voltam em qualquer celular com este app. Sem um deles, ninguém recupera.'), el('p', {}, 'Cadastrar outra digital no Android fecha o cofre para sempre, de propósito. Aí a cópia é o único caminho de volta.')),
    el('p', { cls: 'suave' }, 'Não é a chave da Cloudflare: essa continua em Cofre e nuvem, com senha própria.')];
};
