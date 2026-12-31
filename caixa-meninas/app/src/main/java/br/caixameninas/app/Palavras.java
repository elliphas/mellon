package br.caixameninas.app;

import java.security.SecureRandom;
import java.text.Normalizer;
import java.util.Arrays;
import java.util.HashMap;
import java.util.Map;

/**
 * Senhas em palavras fáceis de ouvir e de dizer, sem Android (testadas por testes/SenhasTeste.java).
 * São 1024 palavras comuns, 10 bits cada, tiradas da lista em português do BIP 39 (licença MIT): sem acento, e as 4 primeiras letras bastam para saber qual é.
 */
final class Palavras {
    /** A senha dita à Muse: 30 bits. O servidor tranca no terceiro erro, então são 3 chances em 1 bilhão. */
    static final int DA_MUSE = 3;
    /** O código da cópia de segurança: 80 bits, e cada tentativa ainda custa as 600 mil voltas da cifra. */
    static final int DO_CODIGO = 8;
    private static final SecureRandom SORTE = new SecureRandom();
    private static final String[] LISTA = (
            "abaixo abater abelha aberto abismo abrigar absoluto absurdo abutre acabado acalmar acampar acaso aceitar acelerar acessar acima acomodar acordar adaptar adega adesivo adeus adiante "
            + "admirar adorar adquirir advogado aeronave afastar agarrar agitado agora agradar aguardar agulha ajoelhar ajudar ajustar alarme alavanca aldeia alegria alertar alface alfinete algum "
            + "aliviar almofada alterar altitude alugar aluno alvo amador amarelo ambas ambiente ameixa amizade amoroso amostra ampliar analisar anarquia anatomia anel anexo animar anjo anomalia "
            + "anotado ansioso anterior anunciar anzol apanhado apelido apertada apesar apetite apito aplauso apoio apontar aposta aprendiz aprovar aquecer arame aranha ardente areia arriscar "
            + "arrumar arsenal arterial artigo assinar assunto atacado atalho atender atingir ativo atrevido atriz atual atum aumentar aura aurora avaliar avante avental avesso avisar azeite "
            + "bacia bagagem bairro baleia balsa bandeira banho banquete barato baronesa barraca barulho baseado bastante batata batedor batida batom baunilha beber beijo beisebol beleza bendito "
            + "bengala besouro bexiga bico bilhete biologia biscoito bispo bloco bloquear boato bocado bochecha boletim bolha bolo bombeiro bonde bonita borda borracha boxeador brasa briga brilho "
            + "brincar buraco busca buzina cabana cabelo cabo cachorro cadeado caipira calcular caldeira calmante camada camisa campanha cancelar caneta canguru canhoto canivete canoa cansado "
            + "cantar capela capricho capuz carbono cardeal careca carneiro carpete carreira cartaz carvalho casaco casca castelo casulo cavalo caverna cebola celebrar celular cenoura cerveja "
            + "chaleira chamado chapada charme chatice chave chefe chegada cheiro chicote chifre chover chumbo chutar chuva cicatriz cidade ciente cimento cinto cinza circuito cirurgia citar "
            + "clareza clone clube cobaia cobertor cobrar coelho cogumelo coiote colar coleira colher coluna comando combinar comentar complexo comum concha conectar confuso congelar conhecer "
            + "consumir contrato convite cooperar copo coquetel coragem corporal correio coruja corvo costela couro couve covil cozinha cratera creche creme crer crise criticar crosta crua "
            + "cruzeiro cuidado culpar cultura cumprir cupido curativo curto cuspir damasco debater dedicado defesa degrau deitado deixar delegado demanda demitir dentista depois depressa deriva "
            + "derramar desafio descanso desenho deslize destaque desviar detonar deusa dever devido diminuir dinastia dinheiro direto discreta disfarce disparo distante divulgar dizer dolorido "
            + "dourado doutor duende dueto duplo duquesa durante educado efeito elenco elevador eliminar emenda empatia emprego empurrar encontro enfeite enfim enquanto enrolado ensaio ensino "
            + "ensopado entanto entidade entrada enviado envolver enxofre erva escola escrita escuta esfregar espelho esponja espreita esquerda estaca esteira esticar estrela estudo esvaziar "
            + "etiqueta evacuar evidente evoluir exagero examinar exato exausto excesso executar exemplo exibir exigente expandir exposto expresso expulsar externo fabricar fabuloso facial fada "
            + "faixa falar falta familiar fantoche farinha fatia fator favorita fazenda fechado fenda feno fera feriado ferver festejar ficar fileira filho filme firmeza fita fixo flora flutuar "
            + "fluxo fogo foguete folheto formiga forno forte fralda frango frasco freira frente fugir fungo furioso futebol gabinete gaiola galho galinha ganhar garagem garfo garrafa gasto gata "
            + "gatilho gaveta gelado geleia gelo generoso genial genro gerador gesso girafa global glorioso golfe gorjeta governar grampo gratuito graxa greve gritaria grosso guaxinim guiar "
            + "guincho guru harmonia haver herdar hesitar hino hipnose hipoteca hoje homem honesto honrado iate ideia ignorado igreja ilha iluminar imagem imediato imenso iminente imortal impacto "
            + "impedir implante impor imprensa impune incluir infantil infinito informal inicial inimigo injetar inocente inquieto inseto insistir inspetor instalar intacto integral invasor "
            + "inverno invocar iogurte irritado isca isolado isqueiro janeiro janta jardim jarro jato javali jogador joia jornal jovem juiz julho jurado juro justa lagoa lamber lamentar lanche "
            + "laranja lareira largura lasanha lateral lazer lealdade legado legista leitura lembrete leme leste levar liberal liderar ligar ligeiro limitar limpador linda linhagem litoral livro "
            + "lixeira locutor lona longe lorde lotado loteria luar lucro lutador luva macaco machado macio madeira madrinha maior mais malha manada mancha manequim manter marcador marfim margem "
            + "marinho martelo mascote massagem mastigar matinal medalha medida melancia melhor membro memorial menos mensagem mental merecer mergulho mesada mesmo mestre metade meteoro mexer "
            + "milagre minhoca ministro minoria misturar moderno moeda moinho moleza molho montanha morango morcego mordomo mostarda motel motim moto muda muito mundial muralha muscular museu "
            + "musical nacional nascer nativa natureza navalha navegar navio neblina negociar nervoso neta neural nevasca nevoeiro ninar ninho nobreza noite noiva nomear nordeste notar noturno "
            + "novo nuvem obedecer objetivo obrigado obscuro obter ocidente ocorrer ocupado ofegante ofensiva oficina olhar ombro omelete ontem operador oponente oposto orar ordem orfanato "
            + "orgulho oriental origem osso otimismo ousadia outono outubro ouvido ovelha paciente pacote padaria padrinho pagar painel paisagem palavra palestra palito pancada panela panfleto "
            + "panqueca papagaio papelada parcial parede partida passado patente patinar peculiar pediatra pedra pegada peixe pele pendurar penhasco pente perceber perfeito pergunta perito "
            + "permitir perna pertence peruca pesquisa pessoa piada picado piedade pilotar pimenta pincel pinguim pintar pipoca piscar planta platina pneu poeira polegada pomba pontaria porta "
            + "possuir postal pote poupar pouso praia prancha prato prece predador prefeito preparar pretexto prevenir princesa privado processo produto profeta proibido projeto prometer protetor "
            + "publicar pudim pular pulmonar pulseira pureza quadra quantia quarto quase quebrar queda queijo quente querido rainha raio raiva ranger rapidez raposa rascunho rasgar realeza "
            + "rebelde recado recente recheio recibo recordar recrutar recuar rede redimir redonda reduzida refletir regime regra reinado reitor rejeitar relativo remorso reparo repleto repolho "
            + "represa resgatar resolver respeito restante resumir retirar revelar revolta riacho rica rigoroso ringue risada risco rodada rodeio rodovia roleta rosto rota roteiro rotina roupa "
            + "roxo rumo sabor sacola sacudir saga sagrada salada salgado saliva salsicha saltar salvador samurai sangue sanidade sapato sargento saudade secar segredo segundo selvagem semanal "
            + "semente senador sentado separado sereia serra servo setembro setor sigilo silicone simpatia sinal sincero singular sintonia sirene soberano sobra socorro sogro soja soletrar "
            + "solteiro sombrio sonhador sono sorrir sotaque sozinho subida subsolo sucata sucesso suco sudeste sugerir sujeito sumir suor superior suposto surpresa surreal suspiro sustento "
            + "tabela tagarela talvez tamanho tampa tanto tarefa tatuagem taxista teatral tecido teclado teia telefone telhado tempero tenente tentar terno terreno tese tesoura testado teto "
            + "textura tigela tijolo toalha tocha tolerar tomada torneio torrada torto toupeira trabalho tradutor trajeto trama trancar traseiro travar treino tremer tribo triplo trocar trunfo "
            + "truque tudo turbo turma umbigo unha unidade uniforme urso usado usina vacina vala valente validade valores vantagem vaqueiro varanda varrer vassoura vazar veludo vencedor ventre "
            + "verbal verdade vereador vergonha vermelho vespa vestido viagem viajar viatura vigiar vilarejo violeta virada virtude visitar visto vizinho voador voar volante vontade xadrez xarope "
            + "xerife xingar zangado zelador zombar zumbido").split(" ");
    private static final Map<String, String> COMECOS = new HashMap<>();
    static { for (String p : LISTA) COMECOS.put(comeco(p), p); }

    static int quantas() { return LISTA.length; }
    private static String comeco(String p) { return p.length() > 4 ? p.substring(0, 4) : p; }
    static String[] sortear(int n) {
        String[] r = new String[n];
        for (int i = 0; i < n; i++) r[i] = LISTA[SORTE.nextInt(LISTA.length)];
        return r;
    }
    static String daMuse() { return String.join(" ", sortear(DA_MUSE)); }
    /** Para sites: maiúsculas, traços e dois números, porque muitos exigem. Uns 47 bits. */
    static String paraSite() {
        StringBuilder s = new StringBuilder();
        for (String p : sortear(4)) s.append(Character.toUpperCase(p.charAt(0))).append(p.substring(1)).append('-');
        return s.append(10 + SORTE.nextInt(90)).toString();
    }

    /** As palavras escritas pela pessoa, com qualquer espaço, vírgula, número de ordem, maiúscula ou acento. Só o começo de cada uma já serve. */
    static String[] ler(String t, int n) throws Exception {
        String[] l = Arrays.stream(Normalizer.normalize(t, Normalizer.Form.NFD).replaceAll("\\p{M}", "").toLowerCase(java.util.Locale.ROOT).split("[^a-z]+")).filter(x -> !x.isEmpty()).toArray(String[]::new);
        for (int i = 0; i < l.length; i++) {
            String p = COMECOS.get(comeco(l[i]));
            if (p == null || !(p.startsWith(l[i]) || l[i].startsWith(p))) throw new Exception("A palavra " + (i + 1) + ", " + l[i] + ", não está na lista do código. Confira as letras.");
            l[i] = p;
        }
        if (l.length != n) throw new Exception("O código tem " + n + " palavras, e aqui " + (l.length == 1 ? "há 1." : "há " + l.length + "."));
        return l;
    }
}
