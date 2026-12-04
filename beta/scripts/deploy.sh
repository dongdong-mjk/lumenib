#!/bin/bash
# 사이트 올리기 (12/4)
#   ./scripts/deploy.sh beta   → 테스트 주소 /lumenib/beta/ 만 바뀌어요 ("베타에 올려")
#   ./scripts/deploy.sh main   → 실제 주소 /lumenib/ 가 바뀌어요, beta 폴더는 그대로 ("실제로 올려")
# 두 번째 값으로 올릴 브랜치를 고를 수 있어요 (기본 one-sheet).
# 깃허브 페이지는 main 브랜치를 그대로 내보내요. 베타는 main 안의 beta 폴더라서, 둘 다 main에 올라가요.
set -euo pipefail
target=${1:?"beta 또는 main"}
ref=${2:-one-sheet}
src=$(git rev-parse --show-toplevel)
url=$(git -C "$src" remote get-url origin)
tmp=$(mktemp -d); trap 'rm -rf "$tmp"' EXIT
rev=$(git -C "$src" rev-parse --short "$ref")

git clone -q --depth 1 --branch main "$url" "$tmp/site"
mkdir "$tmp/snap"
git -C "$src" archive "$ref" | tar -x -C "$tmp/snap"

case "$target" in
  beta)
    rm -rf "$tmp/snap/ios" "$tmp/snap/supabase"
    mkdir -p "$tmp/site/beta"
    rsync -a --delete "$tmp/snap/" "$tmp/site/beta/"
    msg="베타 올림: $ref $rev"
    ;;
  main)
    rsync -a --delete --exclude .git --exclude /beta "$tmp/snap/" "$tmp/site/"
    msg="실제 올림: $ref $rev"
    ;;
  *) echo "beta 또는 main" >&2; exit 1 ;;
esac

cd "$tmp/site"
git add -A
if git diff --cached --quiet; then echo "바뀐 것 없음"; else git commit -qm "$msg"; fi
for i in 1 2 3 4; do git push -q origin main && break; sleep $((i * 3)); done
[ "$target" = main ] && git -C "$src" push -q origin "$ref:capacitor-ios" || true
echo "$msg"
