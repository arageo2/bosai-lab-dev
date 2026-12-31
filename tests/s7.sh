#!/bin/bash
# S7 の画面の試験を4つに分けて同時に動かす。1つでも不合格か中断があれば、終了コード1
cd "$(dirname "$0")/.."; mkdir -p dist; rm -f dist/v[1234].txt; p=(); bad=0
for i in 1 2 3 4; do PART=$i/4 timeout ${T:-200} node tests/s7.mjs > dist/v$i.txt 2>&1 & p+=($!); done
for i in 0 1 2 3; do wait ${p[$i]} || { bad=1; echo "$((i+1))/4 は不合格か中断（dist/v$((i+1)).txt）"; }; done
grep -hE '^不合格|[0-9]+/[0-9]+ 合格|Error' dist/v[1234].txt
exit $bad
