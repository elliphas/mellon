// Gera caixa-meninas/modelo/, o repositório modelo para outras pessoas, a partir do servidor e do fluxo que valem aqui. Rode depois de mudar qualquer um deles.
// node caixa-meninas/ferramentas/gerar-modelo.mjs   | --conferir: não grava; falha se o modelo estiver diferente
// A pasta também vai dentro do APK: é de servidor/ que o app publica sem o GitHub.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs'; import { dirname, join, relative } from 'node:path'; import { fileURLToPath } from 'node:url';
const AQUI = dirname(fileURLToPath(import.meta.url)), CASA = join(AQUI, '..'), SAIDA = join(CASA, 'modelo'), ler = (p) => readFileSync(join(CASA, p), 'utf8');
/** Cada troca tem de achar o texto exatamente uma vez: se o fluxo de origem mudar, isto falha aqui, e não na casa de quem usa. */
const trocar = (t, pares) => pares.reduce((s, [de, por]) => { if (s.split(de).length !== 2) throw new Error('Mudou na origem, confira a troca: ' + de.slice(0, 80)); return s.replace(de, () => por); }, t);

const arquivos = {};
for (const f of ['caixa.js', 'cadastro.mjs', 'campainhas.mjs', 'conferir-texto.mjs', 'textos.mjs']) arquivos['servidor/' + f] = ler('servidor/' + f);
arquivos['servidor/package.json'] = trocar(ler('servidor/package.json'), [['../testes/testar_servidor.mjs', '../testes/conferir.mjs']]);
arquivos['servidor/migracao.mjs'] = '// Só a caixa de origem tinha valores de antes do cadastro. As outras nascem vazias.\nexport const ATUAL = null;\n';
arquivos['servidor/wrangler.toml'] = trocar(ler('servidor/wrangler.toml'), [['# a ligação [[send_email]] é posta pelo fluxo caixa-meninas-servidor.yml, só quando', '# a ligação [[send_email]] e PUBLICADA_POR são postas pelo fluxo publicar.yml; o e-mail, só quando']]);
arquivos['testes/conferir.mjs'] = ler('ferramentas/modelo/conferir.mjs'); arquivos['README.md'] = ler('ferramentas/modelo/README.md');
arquivos['.gitignore'] = 'node_modules/\n.wrangler/\n.dev.vars\n';
const fluxo = ler('../.github/workflows/caixa-meninas-servidor.yml'), i = fluxo.indexOf('on:\n');
arquivos['.github/workflows/publicar.yml'] = `name: Publicar a caixa

# Publica a sua caixa (Worker + Durable Object, plano grátis da Cloudflare). Só manual: nunca publica sozinho.
# Segredos do repositório: CLOUDFLARE_API_TOKEN (permissão Workers Scripts, Edit) e CAIXA_RESUMO_DONO (o app mostra e copia).
# Opcionais, para as campainhas: CAIXA_ROTINA_ID e CAIXA_ROTINA_TOKEN, CAIXA_EMAIL_DE e CAIXA_EMAIL_PARA. Não altera DNS.
` + trocar(fluxo.slice(i), [
  ['concurrency: caixa-meninas-servidor', 'concurrency: publicar-a-caixa'], ['working-directory: caixa-meninas/servidor', 'working-directory: servidor'],
  [' # sem este segredo a campainha por e-mail fica desligada (a Muse confere a caixa por script)', ''], ['secrets.CAIXA_EMAIL_MUSE }}', "secrets.CAIXA_EMAIL_PARA }}\n      PUBLICADA_POR: github-${{ github.repository_id }}"],
  ['node ../testes/testar_servidor.mjs', 'node ../testes/conferir.mjs'], ['Ligar o e-mail da Muse, se', 'Ligar a campainha por e-mail, se'],
  ['Sem CAIXA_EMAIL_DE e CAIXA_EMAIL_MUSE: a Muse não recebe campainha por e-mail.', 'Sem CAIXA_EMAIL_DE e CAIXA_EMAIL_PARA: sem campainha por e-mail.'], ['Sem CAIXA_ROTINA_ID e CAIXA_ROTINA_TOKEN: o Claude não é acordado.', 'Sem CAIXA_ROTINA_ID e CAIXA_ROTINA_TOKEN: sem campainha por rotina.'],
  [`          echo "SUBDOMINIO=$(curl -sS -H "$h" "$api/accounts/$conta/workers/subdomain" | jq -r '.result.subdomain // empty')" >> "$GITHUB_ENV"\n`,
   `          sub=$(curl -sS -H "$h" "$api/accounts/$conta/workers/subdomain" | jq -r '.result.subdomain // empty')
          if [ -z "$sub" ]; then echo "::error::A sua conta ainda não tem o endereço workers.dev. Abra uma vez a página dos Workers na Cloudflare e publique de novo."; exit 1; fi
          echo "SUBDOMINIO=$sub" >> "$GITHUB_ENV"
      - name: Conferir se já há uma caixa de outro caminho
        run: |
          r=$(curl -sS -w '\\n%{http_code}' -H "Authorization: Bearer $CLOUDFLARE_API_TOKEN" "https://api.cloudflare.com/client/v4/accounts/$CLOUDFLARE_ACCOUNT_ID/workers/scripts/caixa-meninas/settings")
          case "\${r##*$'\\n'}" in
            404) echo "Primeira publicação." ;;
            200) por=$(printf '%s' "\${r%$'\\n'*}" | jq -r '[.result.bindings[]? | select(.name == "PUBLICADA_POR") | .text] | first // empty')
              if [ "$por" != "$PUBLICADA_POR" ]; then echo "::error::Já existe nesta conta uma caixa publicada por outro caminho. Nada foi trocado. Atualize pelo mesmo caminho de antes."; exit 1; fi ;;
            *) echo "::error::Não consegui saber se já existe uma caixa nesta conta. Confira se a chave tem a permissão Workers Scripts, Edit."; exit 1 ;;
          esac
          printf '\\n[vars]\\nPUBLICADA_POR = "%s"\\n' "$PUBLICADA_POR" >> wrangler.toml
`],
  [`          grep -q "$url" ../app/src/main/java/br/caixameninas/app/Rede.java || echo "::warning::O endereço no app (Rede.java, SERVIDOR) não é $url. Dá para trocar no app, em Mais, Servidor."\n`, '          echo "::notice title=Endereço da caixa::$url"\n'],
]);
for (const [f, t] of Object.entries(arquivos)) if (/elliphas|mellon|valfenda-sam|animaescuta|Rede\.java/i.test(t)) throw new Error('Sobrou coisa da origem em ' + f);

const existem = (d) => (existsSync(d) ? readdirSync(d, { withFileTypes: true }).flatMap((x) => (x.isDirectory() ? existem(join(d, x.name)) : [relative(SAIDA, join(d, x.name))])) : []);
if (process.argv.includes('--conferir')) {
  const l = existem(SAIDA), ruins = [...Object.keys(arquivos).filter((f) => !l.includes(f) || readFileSync(join(SAIDA, f), 'utf8') !== arquivos[f]), ...l.filter((f) => !(f in arquivos))];
  if (ruins.length) { console.log('O modelo está diferente do código: ' + ruins.join(', ') + '. Rode: node caixa-meninas/ferramentas/gerar-modelo.mjs'); process.exit(1); } console.log('O modelo está igual ao código.');
} else { rmSync(SAIDA, { recursive: true, force: true }); for (const [f, t] of Object.entries(arquivos)) { mkdirSync(dirname(join(SAIDA, f)), { recursive: true }); writeFileSync(join(SAIDA, f), t); } console.log('Modelo gerado em caixa-meninas/modelo: ' + Object.keys(arquivos).length + ' arquivos.'); }
