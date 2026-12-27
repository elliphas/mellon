# Tira as funções do andrew.cmd sem abrir janela nenhuma e testa a lógica. Uso: bash andrew/testes/testar.sh
$ErrorActionPreference = 'Stop'
$texto = [IO.File]::ReadAllText((Join-Path $PSScriptRoot '../andrew.cmd'))
$tk = $null; $erros = $null
$ast = [Management.Automation.Language.Parser]::ParseInput($texto.Substring($texto.IndexOf('#:' + 'PS')), [ref]$tk, [ref]$erros)
if ($erros.Count) { $erros | ForEach-Object { Write-Host "SINTAXE linha $($_.Extent.StartLineNumber): $($_.Message)" }; exit 1 }
foreach ($f in $ast.FindAll({ param($n) $n -is [Management.Automation.Language.FunctionDefinitionAst] }, $false)) { . ([scriptblock]::Create($f.Extent.Text)) }
$script:n = 0; $script:falhas = 0
function Ok($c, $nome) { $script:n++; if (-not $c) { Write-Host "FALHOU: $nome"; $script:falhas++ } }

# "$nome?" no PowerShell procura a variável "nome?" e a pergunta sai sem o nome
$soltas = @($ast.FindAll({ param($n) $n -is [Management.Automation.Language.VariableExpressionAst] -and $n.VariablePath.UserPath -match '\w\?$' }, $true))
Ok (-not $soltas.Count) "interrogação colada em variável: $($soltas.Extent.Text)"

# ---- máscara (dados inventados)
$nomes = 'fulana', 'PC-SALA'; $hex = 'a1' * 32
function Some($t, $segredo, $fica = '') { $r = (Esconder $t $nomes).texto; Ok ($r -notmatch [regex]::Escape($segredo) -and $r -like "*$fica*") "esconder '$segredo': $r" }
Some 'C:\Users\fulana\Documents\a.txt' 'fulana' '\Documents\a.txt'
Some 'C:\Users\Beltrana Silva\x' 'Beltrana Silva' 'C:\Users\'
Some 'Maiores pastas em c:\users\cicrana:' 'cicrana' ':'
Some '{"p":"C:\\Users\\cicrana\\x"}' 'cicrana' '\\x'
Some 'C:/Users/cicrana/x' 'cicrana'
Some 'Dono: PC-Sala\Fulana, fim' 'fulana' 'fim'
Some 'Dono: PC-Sala\Fulana, fim' 'PC-Sala'
Some 'S-1-5-21-111-222-333-1001' '111-222'
Some 'escreva para maria.x@exemplo.com.br hoje' 'maria.x' 'hoje'
foreach ($f in '+55 11 91234-5678', '(11) 91234-5678', '(11) 3123-4567', '11 91234-5678', '11912345678', '5511912345678', '91234-5678') { Some "ligue $f já" $f 'já' }
foreach ($i in '192.168.0.12', '8.8.8.8', '2001:db8::1f', 'fe80::1a2b:3c4d%12') { Some "IP: $i." $i }
Some 'IPv6:fe80::1a2b' 'fe80::1a2b'
Some '00-1A-2B-3C-4D-5E' '1A-2B'
Some '00:1a:2b:3c:4d:5e' '1a:2b'
Some "https://x.workers.dev/mcp/$hex" $hex 'workers.dev/mcp/'
Some "sha $hex" $hex
Some 'password = "duas palavras"' 'duas palavras'
Some 'client_secret: abcdef' 'abcdef'
Some 'programa --token abcdef -x' 'abcdef' '-x'
Some 'Authorization: Bearer abc.def' 'abc.def'
Some 'https://eu:senhaboa@site.com' 'senhaboa' 'site.com'
Some 'ghp_abcdefghijklmnopqrstuvwxyz' 'ghp_abc'
Some 'chave ABCDE-12345-FGHIJ-67890-KLMNO' '12345'
Some "Conteúdo da Chave            : wifi1234`r`nx" 'wifi1234' "`r`nx"
Some "Cookie: a=1; b=2`r`nx" 'b=2' "`r`nx"
foreach ($t in 'Disco C: livre 120,5 GB de 465 GB', 'Programa, versão 3.0.20.1', 'às 10:20:30 de 26/12/2026', 'C:\Users\Public\x', 'C:\Windows\System32', '127.0.0.1', '[Math]::Add', 'foto-2025-2026.jpg', 'Memória livre: 8 GB') {
    $r = Esconder $t $nomes; Ok ($r.texto -ceq $t -and $r.trocas -eq 0) "não mexer em '$t': $($r.texto)"
}
Ok ((Esconder "a`0b`nc" $nomes).texto -ceq "ab`r`nc") 'tira a letra que cortaria a prévia'
Ok ((Esconder 'Rua das Flores' $nomes @('das flores')).texto -ceq 'Rua [escondido]') 'palavra escolhida'
Ok ((Esconder 'a a@b.com 8.8.8.8' $nomes).trocas -eq 2) 'conta as trocas'

# ---- só leitura
foreach ($c in 'Get-Volume', 'Get-Process | Sort-Object WS -Descending | Select-Object -First 5 Name, WS', 'Get-ChildItem C:\ | Where-Object { $_.Length -gt 1GB }', 'gci $env:TEMP | % { "$($_.Name)" }',
    '$x = Get-Service; $x | Where-Object Status -eq Running', 'Get-Item C:\x 2>$null', 'ipconfig /all', 'netstat -ano', 'Get-CimInstance Win32_BIOS | Format-List', 'if (Test-Path C:\x) { Get-Content C:\x }', "Get-PSDrive | Select-Object @{ n = 'gb'; e = { `$_.Free / 1GB } }") {
    Ok ((Aviso-Comando $c) -eq '') "é só leitura: $c"
}
foreach ($c in '', 'Remove-Item C:\x', 'Get-ChildItem | Remove-Item', 'Get-ChildItem | % Delete', 'gci | ForEach-Object -MemberName Delete', '(Get-Item C:\x).Delete()', 'Get-Process | % { $_.Kill() }', '& "Get-Item" x', '. .\x.ps1', '& $x',
    'Get-Content C:\x > C:\y', 'Get-Date | Out-File C:\x', 'Get-Date | Set-Content C:\x', 'Get-Date | Tee-Object C:\x', '$env:Path = "x"', '${C:\x.txt} = 1', '$function:ls = { 1 }', '${C:\x}++', '[IO.File]::Delete("C:\x")', '[IO.StreamWriter]"C:\x"',
    'iex "rm x"', 'Get-Date; Stop-Computer', 'Write-Output "$(Remove-Item C:\x)"', 'Select-Object @{ n = 1; e = { Remove-Item x } }', 'ipconfig /release', 'hostname novo', 'Get-Process -ComputerName x', 'Get-CimInstance -Cn x Win32_BIOS',
    'Get-ChildItem \\x\y', 'Get-ChildItem \/x/y', 'Get-CimInstance Win32_Product', 'winget upgrade --all', 'Get-Item (', 'function Get-Date { rm x }; Get-Date', 'Get-Content @p', 'notepad', 'Get-Clipboard', '$x = [IO.File]', 'Set-Service x', "Get-Date`nrd /s x", '$PSDefaultParameterValues = @{}') {
    Ok ((Aviso-Comando $c) -ne '') "tem de avisar: $c"
}

# ---- endereço
$Pasta = Join-Path ([IO.Path]::GetTempPath()) "andrew-teste-$PID"; New-Item -ItemType Directory -Force $Pasta | Out-Null
$ArqClaude = "$Pasta/e.txt"; $utf8 = New-Object Text.UTF8Encoding $true; $url = "https://um.exemplo.dev/mcp/$hex"
Ok ((Ler-Endereco " $url ").chave -ceq $hex -and (Ler-Endereco $url).base -ceq 'https://um.exemplo.dev') 'lê o endereço'
foreach ($r in "http://um.exemplo.dev/mcp/$hex", 'https://um.exemplo.dev/mcp/abc', "$url`nx", "https://a@b.com/mcp/$hex", '') { Ok (-not (Ler-Endereco $r)) "endereço errado: $r" }
Ok (-not (Endereco-Claude)) 'sem arquivo, sem endereço'
Guardar-Endereco $url
Ok ((Endereco-Claude).chave -ceq $hex) 'guarda e lê de volta'
Ok ([IO.File]::ReadAllText($ArqClaude) -notmatch $hex) 'o arquivo não tem a chave escrita'

# ---- conversa com o conector (o código de verdade, no Node)
if (Get-Command node -ErrorAction SilentlyContinue) {
    $i = New-Object Diagnostics.ProcessStartInfo 'node', (Join-Path $PSScriptRoot 'servidor.mjs'); $i.RedirectStandardOutput = $true; $i.UseShellExecute = $false
    $p = [Diagnostics.Process]::Start($i)
    try {
        $base = "http://127.0.0.1:$($p.StandardOutput.ReadLine())"
        function Endereco-Claude { @{ base = $base; chave = $hex } }
        function Avisar($t) { $script:avisado = $t }
        function Mcp($nome, $a = @{}) {
            $r = Invoke-RestMethod "$base/mcp/$hex" -Method Post -Body (@{ jsonrpc = '2.0'; id = 1; method = 'tools/call'; params = @{ name = $nome; arguments = $a } } | ConvertTo-Json -Depth 5)
            $r.result.content[0].text | ConvertFrom-Json
        }
        Ok (@(Buscar-Sugestoes).Count -eq 0) 'nenhuma sugestão'
        [void](Mcp 'sugerir_comando' @{ titulo = 'cel'; motivo = 'm'; comando = 'id' })
        $s = Mcp 'sugerir_comando' @{ titulo = 'Discos do PC, ação'; motivo = 'm'; comando = 'Get-Volume'; aparelho = 'pc' }
        $l = @(Buscar-Sugestoes)
        Ok ($l.Count -eq 1 -and $l[0].comando -ceq 'Get-Volume' -and $l[0].titulo -ceq 'Discos do PC, ação') 'só a do PC chega, com acento'
        [void](Chamar-Claude 'PUT' '/api/relatorio/pc-1' @{ titulo = 'Título'; texto = "ação <b> & 'x'`r`nfim"; aparelho = 'pc' })
        Ok ((Mcp 'ler_relatorio' @{ relatorio_id = 'pc-1' }).texto -ceq "ação <b> & 'x'`r`nfim") 'o texto chega igual ao da prévia'
        Ok (@(Mcp 'listar_relatorios')[0].aparelho -eq 'pc') 'o relatório conta como do PC'
        Ok (Responder-Sugestao $s.sugestao_id 'executada' 'pc-1') 'responde'
        $feita = @(Mcp 'listar_sugestoes') | ForEach-Object { $_ } | Where-Object sugestao_id -eq $s.sugestao_id
        Ok ($feita.estado -eq 'executada' -and $feita.relatorio_da_resposta -eq 'pc-1') 'a resposta liga ao relatório'
        Ok ((Responder-Sugestao 'naoexiste' 'recusada') -and $script:avisado -like '*não existe mais*') 'sugestão que sumiu: diz o motivo'
        # servidor antigo: ignora o parâmetro e não diz o aparelho
        function Chamar-Claude { [pscustomobject]@{ sugestoes = @([pscustomobject]@{ id = 'a'; titulo = 't'; motivo = 'm'; comando = 'pm list' }) } }
        Ok (@(Buscar-Sugestoes).Count -eq 0) 'com servidor antigo, comando de celular não aparece no PC'
    } finally { $p.Kill() }
} else { Write-Host 'sem node: pulei a conversa com o conector' }
Remove-Item -Recurse -Force $Pasta
if ($script:falhas) { Write-Host "$($script:falhas) de $($script:n) falharam."; exit 1 }
Write-Host "$($script:n) conferências do Andrew, todas passaram."
