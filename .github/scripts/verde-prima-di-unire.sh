#!/bin/bash
# Merge di una PR di Dependabot solo con il collaudo verde (24/12, Orchestratore e audit: il merge automatico non lanciava nessun
# collaudo, e a PC spento un aggiornamento delle azioni poteva rompere i video senza che nessuno lo vedesse). Aspetta che tutti i
# controlli della PR (tranne questo job, "unisci") siano finiti; unisce solo se ci sono, sono tutti verdi o saltati e fra loro c e il
# collaudo "esempio" di video-lungo.yml riuscito. Altrimenti la PR resta aperta. Con --prova scrive la decisione e non unisce.
#   bash .github/scripts/verde-prima-di-unire.sh https://github.com/OWNER/REPO/pull/N [--prova]
set -euo pipefail
PR=$1; R=$(echo "$PR" | sed -E 's#https://github.com/([^/]+/[^/]+)/pull/.*#\1#'); N=${PR##*/}
sha=$(gh api "repos/$R/pulls/$N" --jq .head.sha)
tot=0; fin=-1; gia=0
for t in $(seq 1 80); do
  Q='[.check_runs[] | select(.name != "unisci")]'   # solo gh --jq, niente jq a parte
  read -r tot fin male esempio < <(gh api "repos/$R/commits/$sha/check-runs?per_page=100" --jq "$Q"' | [length, ([.[] | select(.status == "completed")] | length), ([.[] | select(.status == "completed" and .conclusion != "success" and .conclusion != "skipped" and .conclusion != "neutral")] | length), ([.[] | select(.name == "esempio" and .conclusion == "success")] | length)] | @tsv')
  # 31/12: "esempio" parte dopo le parti del collaudo e fra le une e l altro non risulta: senza, si crede solo alla seconda lettura di fila
  if [ "$tot" -gt 0 ] && [ "$tot" = "$fin" ]; then if [ "$esempio" -ge 1 ] || [ "$gia" = 1 ]; then break; fi; gia=1; else gia=0; fi
  sleep 30
done
gh api "repos/$R/commits/$sha/check-runs?per_page=100" --jq "$Q"' | .[] | "controllo \(.name): \(.conclusion // .status)"'
if [ "$tot" -gt 0 ] && [ "$tot" = "$fin" ] && [ "$male" = 0 ] && [ "$esempio" -ge 1 ]; then
  echo "collaudo verde: unisco"
  [ "${2:-}" = "--prova" ] || gh pr merge --squash --delete-branch "$PR"
else
  echo "collaudo non verde, non finito o assente: non unisco, la PR resta aperta"; exit 1
fi
