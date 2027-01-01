#!/bin/bash
# Testes do Som à Parte que rodam no PC: compila tudo com o android.jar e confere a lógica (Regras) e a morte do auxiliar.
cd "$(dirname "$0")/../.." || exit 1
J=$(ls "${ANDROID_HOME:-/opt/android-sdk}"/platforms/android-*/android.jar 2>/dev/null | sort -V | tail -1)
[ -n "$J" ] && command -v javac >/dev/null || { echo "sem android.jar: pulei"; exit 0; }
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
mkdir -p "$tmp/f/rikka/shizuku" "$tmp/f/br/somaparte/app"
cp som-a-parte/testes/Shizuku.txt "$tmp/f/rikka/shizuku/Shizuku.java"
echo 'package br.somaparte.app; final class R { static final class drawable { static final int bloco = 1, icone = 2; } static final class string { static final int app = 3, bloco = 4; } static final class style { static final int Tema = 5, TemaClaro = 6; } }' > "$tmp/f/br/somaparte/app/R.java"
javac -encoding UTF-8 -nowarn -proc:none -cp "$J" -d "$tmp/c" som-a-parte/app/src/main/java/br/somaparte/app/*.java som-a-parte/testes/br/somaparte/app/*.java $(find "$tmp/f" -name '*.java') 2>&1 | grep -A3 'error:' && exit 1
java -Dstdout.encoding=UTF-8 -cp "$tmp/c:$J" br.somaparte.app.TestarRegras 2>/dev/null
