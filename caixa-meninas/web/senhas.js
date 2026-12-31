// Minhas senhas, em Cofre: a página só mostra se há senhas guardadas e se a cópia está em dia, e abre a tela do Android (Senhas.java). Nenhuma senha passa por aqui.
'use strict';
TELAS.senhas = async () => {
  const s = await pedir('senhasEstado'), titulo = el('h2', {}, 'Minhas senhas');
  const abrir = async () => {
    const e = getComputedStyle(document.documentElement), cores = {};
    // o Android só entende a cor com 6 números
    for (const k of ['fundo', 'cartao', 'borda', 'texto', 'suave', 'destaque', 'sobre', 'perigo', 'campo']) { const v = e.getPropertyValue('--' + k).trim(); cores[k] = v.length === 4 ? '#' + [...v.slice(1)].map((x) => x + x).join('') : v; }
    const t = document.documentElement.dataset.tema; await tentar(() => pedir('senhasAbrir', { cores, claro: t === 'claro' || (t === 'auto' && matchMedia('(prefers-color-scheme: light)').matches) }));
  };
  return [titulo, el('p', {}, 'Serve para guardar as suas senhas de sites, de apps e do que quiser, só neste celular.'), el('p', { cls: 'cartao resumo', id: 'se-estado' }, !s.existe ? 'Nada guardado ainda neste celular.' : !s.copiou ? 'Criado, mas sem cópia de segurança. Faça uma: sem ela, trocar de celular ou de digital perde as senhas.' : 'Última cópia de segurança ' + ha(s.copiou) + '.' + (s.atrasada ? ' Há mudanças depois dela: faça outra.' : '')),
    botao(s.existe ? 'Abrir as minhas senhas, com a digital' : 'Começar a guardar, ou trazer de uma cópia', abrir, 'principal larga'),
    el('div', { cls: 'cartao' }, el('h3', {}, 'Como funciona'), el('p', {}, 'Guarde o nome, a senha e uma observação de cada coisa. Para usar, busque pelo nome e toque em copiar, ouvir ou mostrar. O app só fala uma senha se você pedir.'), el('p', {}, 'Elas abrem numa tela separada, cifradas neste celular, e só com a digital: o PIN não serve. Sair dela tranca. Nada vai para a internet, para a caixa nem para as assistentes.')),
    el('div', { cls: 'cartao' }, el('h3', {}, 'Cópia de segurança'), el('p', {}, 'É um arquivo cifrado, que você guarda onde quiser, mais um código de 8 palavras, que aparece uma vez. Com os dois, as senhas voltam em qualquer celular com este app. Sem um deles, ninguém recupera.'), el('p', {}, 'Cadastrar outra digital no Android fecha as senhas para sempre, de propósito. Aí a cópia é o único caminho de volta.'))];
};
