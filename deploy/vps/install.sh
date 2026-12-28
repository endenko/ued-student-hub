#!/bin/bash
# Cài hoặc cập nhật Student Hub trên một máy Ubuntu bất kỳ (Lightsail, VPS Việt Nam...). Chạy lại bao nhiêu lần cũng được.
#   sudo bash install.sh                      hỏi tên miền và địa chỉ MongoDB
#   HUB_DOMAIN=... MONGODB_URI=... sudo -E bash install.sh   không hỏi gì
set -euo pipefail

REPO=${REPO:-https://github.com/endenko/ued-student-hub.git}
REF=${REF:-main}
SRC=${SRC:-}                      # đặt sẵn thư mục mã nguồn thì không tải từ GitHub
DATA=${DATA_DIR:-/srv/hub}

# Bọc trong hàm để git pull thay tệp này giữa chừng cũng không sao.
main() {
  [ "$(id -u)" = 0 ] || { echo "Hãy chạy bằng sudo."; exit 1; }
  cpus=$(nproc)
  ram=$(awk '/MemTotal/ {print int($2 / 1024)}' /proc/meminfo)
  [ "$ram" -ge 1700 ] || { echo "Máy có $ram MB RAM, cần từ 2 GB."; exit 1; }

  if ! docker compose version >/dev/null 2>&1; then
    export DEBIAN_FRONTEND=noninteractive
    apt-get update -q
    apt-get install -yq docker.io docker-compose-v2 git cron unattended-upgrades
  fi
  # Máy 2 GB cần thêm bộ nhớ đệm trên đĩa lúc dựng ứng dụng.
  if [ "$ram" -lt 3500 ] && [ -z "$(swapon --show --noheadings)" ]; then
    fallocate -l 2G /swapfile && chmod 600 /swapfile && mkswap /swapfile >/dev/null && swapon /swapfile
    echo '/swapfile none swap sw 0 0' >> /etc/fstab
  fi
  printf 'net.core.somaxconn=8192\nnet.ipv4.tcp_max_syn_backlog=8192\nvm.swappiness=10\n' > /etc/sysctl.d/90-ued-hub.conf
  sysctl -q --system >/dev/null

  if [ -z "$SRC" ]; then
    SRC=/opt/ued-hub
    [ -d "$SRC/.git" ] || git clone --depth 1 --branch "$REF" "$REPO" "$SRC"
    git -C "$SRC" fetch --depth 1 origin "$REF"
    git -C "$SRC" checkout -q --detach FETCH_HEAD
  fi
  cd "$SRC/deploy/aws/hub"

  if [ ! -f .env ]; then
    domain=${HUB_DOMAIN:-}
    uri=${MONGODB_URI:-}
    if [ -z "$domain" ]; then
      read -rp "Tên miền (ví dụ hub.truong.edu.vn): " domain
      read -rsp "Địa chỉ MongoDB Atlas, bấm Enter để chạy MongoDB ngay trên máy này: " uri; echo
    fi
    [ -n "$domain" ] || { echo "Chưa có tên miền."; exit 1; }
    umask 077
    {
      echo "HUB_DOMAIN=$domain"
      echo "DATA_DIR=$DATA"
      # Chỉ mở web ở một địa chỉ của máy, ví dụ HUB_BIND=127.0.0.1: (có dấu hai chấm). Để trống là mọi địa chỉ.
      [ -z "${HUB_BIND:-}" ] || echo "HUB_BIND=$HUB_BIND"
      echo "HUB_ADMIN_LOGIN=${HUB_ADMIN_LOGIN:-quantri}"
      echo "HUB_ADMIN_PASSWORD=${HUB_ADMIN_PASSWORD:-$(openssl rand -hex 10)}"
      echo "OCR_ENABLED=${OCR_ENABLED:-0}"
      echo "WEB_WORKERS=$((cpus + 1 > 8 ? 8 : cpus + 1))"
      if [ -n "$uri" ]; then
        echo "MONGODB_URI='$uri'"
      else
        echo "COMPOSE_PROFILES=local-db"
        echo "MONGO_PASSWORD=$(openssl rand -hex 24)"
        [ "$ram" -ge 3500 ] && echo "MONGO_CACHE_GB=1" || echo "MONGO_CACHE_GB=0.25"
      fi
    } > .env.new
    mv .env.new .env
    umask 022
  fi
  if grep -q '^OCR_ENABLED=1' .env && [ "$ram" -lt 3500 ]; then
    echo "Quét ảnh cần máy 4 GB RAM trở lên. Đặt OCR_ENABLED=0 trong $PWD/.env rồi chạy lại."; exit 1
  fi

  # Nhiều máy thuê cài sẵn Apache hoặc Nginx, chiếm mất cổng web.
  bind=$(sed -n 's/^HUB_BIND=\(.*\):$/\1/p' .env)
  busy=$(ss -Hltnp '( sport = :80 or sport = :443 )' | awk -v b="$bind" '{a = $4; sub(/:[0-9]+$/, "", a)} b == "" || a == b || a == "0.0.0.0" || a == "*" || a == "[::]"')
  if [ -z "$(docker compose ps -q proxy)" ] && [ -n "$busy" ]; then
    echo "Cổng 80 hoặc 443 đang bị phần mềm khác dùng. Tắt phần mềm đó rồi chạy lại:"; echo "$busy"; exit 1
  fi

  # Docker đôi khi báo cổng 443 bận dù không phần mềm nào giữ (đã gặp một lần trên GitHub), mở lại là được.
  up() { docker compose up -d --remove-orphans --wait --wait-timeout 300 "$@" app ocr redis proxy; }
  up --build || { sleep 10; up; }
  docker image prune -f >/dev/null

  # Sao lưu lúc 1:30 sáng giờ Việt Nam, giữ 14 bản.
  mkdir -p /etc/cron.d
  echo "30 18 * * * root bash $SRC/deploy/vps/backup.sh >> /var/log/ued-hub-backup.log 2>&1" > /etc/cron.d/ued-hub-backup

  domain=$(sed -n 's/^HUB_DOMAIN=//p' .env)
  echo
  echo "Xong. Mở https://$domain sau khi tên miền đã trỏ về máy này và cổng 80, 443 đã mở."
  echo "Tài khoản quản trị đầu tiên nằm trong $PWD/.env, xem bằng: sudo grep HUB_ADMIN $PWD/.env"
}

main "$@"
exit
