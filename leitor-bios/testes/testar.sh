#!/bin/bash
# Testa o Leitor de BIOS no PC: regras puras com telas sintéticas, e o app inteiro no javac.
# O ML Kit entra por moldes (testes/moldes, só as assinaturas usadas); a conta de verdade é do Gradle, no GitHub.
cd "$(dirname "$0")/.." || exit 1
S=app/src/main; J=$S/java/br/leitorbios/app; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT
sem() { grep -v '^Picked up\|^Note:'; }
puras="Palavra Quadro Mapa Perfil Dicionario Leitura Analise Enquadrar Frases Acompanha Aprender Guia Relatorio"
javac -encoding UTF-8 -nowarn -d "$T/puras" $(for c in $puras; do echo "$J/$c.java"; done) testes/br/leitorbios/app/*.java 2>&1 | sem
java -Dfile.encoding=UTF-8 -Dstdout.encoding=UTF-8 -Djava.awt.headless=true -cp "$T/puras" br.leitorbios.app.Testes $S/assets/dicionario.txt 2>&1 | sem > "$T/saida"; cod=${PIPESTATUS[0]}
cat "$T/saida"; [ "$cod" = 0 ] || exit 1

SDK="${ANDROID_HOME:-/opt/android-sdk}"; A=$(ls "$SDK"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1); P=$(ls "$SDK"/build-tools/*/aapt2 2>/dev/null | sort -V | tail -1)
[ -n "$A" ] && [ -n "$P" ] || { echo "sem o SDK do Android: só as regras puras foram testadas"; exit 0; }
X=$(bash ../_padroes/ferramentas/androidx-jars.sh 2>/dev/null)
case "$X" in *camera-core*activity*|*activity*camera-core*) ;; *) echo "sem as bibliotecas androidx: só as regras puras foram testadas"; exit 0 ;; esac
sed 's/<manifest /<manifest package="br.leitorbios.app" /' $S/AndroidManifest.xml > "$T/AndroidManifest.xml"
"$P" compile --dir $S/res -o "$T/res.zip" && "$P" link -I "$A" --manifest "$T/AndroidManifest.xml" --min-sdk-version 29 --target-sdk-version 35 --java "$T/r" -A $S/assets -o "$T/x.apk" "$T/res.zip" || exit 1
mkdir -p "$T/app"
javac -encoding UTF-8 -proc:none -nowarn -cp "$A:$X" -d "$T/app" $(find $S/java testes/moldes "$T/r" -name '*.java') 2>&1 | sem > "$T/erros"
if grep -q 'error:' "$T/erros"; then head -40 "$T/erros"; exit 1; fi
echo "Java e recursos do app: compilam (ML Kit por moldes)."
