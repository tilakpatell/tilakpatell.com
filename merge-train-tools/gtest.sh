R=tilakpatell/tilakpatell.com
guard() { local n=$1 why=""; case " 2698 " in *" $n "*) echo "on the hold list"; return 1;; esac
  while IFS=$'\t' read -r st f a d prev; do [ -z "$f" ] && continue
    if [[ "$f" =~ ^public/.*\.(glb|gltf|bin|fbx|obj|ktx2|png|jpe?g|webp|avif|hdr|exr|basis|dds|tga|usdz|blend)$ ]] && [ "$st" != added ]; then why="$why; $st $f"; fi
    if [[ "$f" =~ ^src/ ]] && ! [[ "$f" =~ \.test\. ]] && [ "$st" = removed ]; then why="$why; deleted $f"; fi
  done < <(gh api "repos/$R/pulls/$n/files?per_page=100" --paginate --jq '.[] | [.status,.filename,(.additions|tostring),(.deletions|tostring),(.previous_filename//"")] | @tsv')
  [ -n "$why" ] && { echo "${why#; }"; return 1; }; return 0; }
for n in "$@"; do if g=$(guard $n); then echo "#$n PASS"; else echo "#$n HOLD: $g"; fi; done
