#!/bin/bash
# Builds lib/photo/fast.ts from fast.c. Needs a clang that knows wasm32, and wasm-ld or rust-lld: CLANG=... LLD="..." tools/photo/fast.sh
cd "$(dirname "$0")" && t=$(mktemp -d) || exit 1
${CLANG:-clang} --target=wasm32 -O3 -msimd128 -ffast-math -nostdlib -fno-builtin -c fast.c -o $t/fast.o && ${LLD:-wasm-ld} --no-entry --strip-all --import-memory -z stack-size=0 $t/fast.o -o $t/fast.wasm || exit 1
b=$(base64 < $t/fast.wasm | tr -d '\n'); n=$(wc -c < $t/fast.wasm)
printf '/** tools/photo/fast.c as WebAssembly, %s bytes. Made by tools/photo/fast.sh, not by hand. */\nexport const FAST = "%s";\n' $n "$b" > ${OUT:-../../lib/photo/fast.ts}; echo "$n bytes"; rm -r $t
