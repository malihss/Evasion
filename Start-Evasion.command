#!/bin/bash
cd "$(dirname "$0")" || exit 1
/bin/bash ./start.sh
result=$?
if [ "$result" -ne 0 ]; then
    printf '\nLe lancement a échoué. Les détails figurent au-dessus.\nAppuie sur Entrée pour fermer. '
    read -r answer
fi
exit "$result"
