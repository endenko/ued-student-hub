#!/bin/bash
# Chép toàn bộ dữ liệu ra một tệp nén, giữ 14 bản. Dùng được cho cả MongoDB trên máy và Atlas.
#   sudo bash backup.sh                 sao lưu
#   sudo bash backup.sh restore <tệp>   khôi phục, ghi đè dữ liệu hiện có
set -euo pipefail
cd "$(dirname "$0")/../aws/hub"
dir=$(sed -n 's/^DATA_DIR=//p' .env)/backup
mkdir -p "$dir" && chmod 700 "$dir"

if [ "${1:-}" = restore ]; then
  docker compose run --rm -T --no-deps dump sh -c 'mongorestore --quiet --uri="$MONGODB_URI" --gzip --archive --drop --nsInclude="$MONGODB_DB_NAME.*"' < "$2"
  echo "Đã khôi phục từ $2"
  exit
fi
file=$dir/hub-$(date +%F-%H%M).gz
umask 077
trap 'rm -f "$file.part"' EXIT
docker compose run --rm -T --no-deps dump sh -c 'mongodump --quiet --uri="$MONGODB_URI" --db="$MONGODB_DB_NAME" --gzip --archive' > "$file.part"
[ -s "$file.part" ] || { echo "$(date '+%F %T') Sao lưu lỗi"; exit 1; }
mv "$file.part" "$file"
ls -1t "$dir"/hub-*.gz | tail -n +15 | xargs -r rm --
echo "$(date '+%F %T') $file $(du -h "$file" | cut -f1)"
