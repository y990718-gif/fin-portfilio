#!/usr/bin/env bash
# 홈서버 배포: origin/main 의 최신 커밋으로 맞추고 의존성 설치·웹 빌드 후 서비스를 재시작하고 앞단(Caddy) 설정을 반영한다.
# 컨테이너 안에서 root 로 실행한다: GitHub Actions(배포 워크플로)가 sudo 래퍼로 부르거나, 직접
# `bash /opt/morning-brief/infra/home-server/deploy.sh`.
#
# git checkout 이 실행 중인 이 파일을 바꿀 수 있으므로, 본문 전체를 main() 에 넣고 끝에서 exit 한다.
# bash 는 함수 정의를 끝까지 읽은 뒤에 실행하므로 도중에 파일이 바뀌어도 영향을 받지 않는다.
set -euo pipefail

main() {
  local app_dir=/opt/morning-brief
  local app_user=morning-brief
  # 서비스 사용자도 읽을 수 있는 곳에 uv 가 Python 을 설치하게 한다
  local python_dir=/opt/morning-brief-python

  # corepack 0.36+ 는 현재 폴더의 .corepack.env 를 읽는다. /root·러너 작업 폴더는 서비스 사용자가 못 읽으므로 앱 폴더로 옮긴다
  cd "$app_dir"

  # COREPACK_ENABLE_DOWNLOAD_PROMPT=0: packageManager 의 pnpm 버전이 바뀌어도 비대화형 배포에서 묻지 않고 받는다
  as_app() {
    sudo -u "$app_user" -H env UV_PYTHON_INSTALL_DIR="$python_dir" COREPACK_ENABLE_DOWNLOAD_PROMPT=0 \
      PATH="/usr/local/bin:/usr/bin:/bin" "$@"
  }

  echo "[deploy] main 최신 커밋 받기"
  as_app git -C "$app_dir" fetch --quiet origin main
  as_app git -C "$app_dir" checkout --quiet --detach origin/main
  echo "[deploy] 배포 커밋: $(as_app git -C "$app_dir" log --oneline -1)"

  echo "[deploy] API 의존성 설치"
  as_app uv --directory "$app_dir/apps/api" sync --locked --no-dev

  echo "[deploy] 웹 빌드"
  as_app pnpm --dir "$app_dir" install --frozen-lockfile
  as_app pnpm --dir "$app_dir" build:web

  echo "[deploy] 서비스 재시작"
  systemctl restart morning-brief-api morning-brief-worker

  # 앞단 Caddy: 레포의 Caddyfile 을 검사한 뒤 넣고 다시 불러온다. Funnel 은 Caddy(8080)를 보므로 없으면 배포 실패
  echo "[deploy] Caddy 설정 반영"
  if ! command -v caddy >/dev/null; then
    echo "[deploy] caddy 가 없습니다. infra/home-server/README.md '처음 한 번 1. 도구 설치' 대로 설치하세요" >&2
    return 1
  fi
  caddy validate --config "$app_dir/infra/home-server/Caddyfile" --adapter caddyfile >/dev/null
  install -m 644 -o root -g root "$app_dir/infra/home-server/Caddyfile" /etc/caddy/Caddyfile
  systemctl reload-or-restart caddy

  local healthy=false
  for _ in $(seq 1 30); do
    if curl -fsS http://127.0.0.1:8000/api/health >/dev/null; then
      healthy=true
      break
    fi
    sleep 1
  done
  if [ "$healthy" != true ]; then
    echo "[deploy] API 가 30초 안에 응답하지 않습니다: journalctl -u morning-brief-api -n 50" >&2
    return 1
  fi
  # 바깥 요청이 실제로 지나가는 길(Caddy → API)로 한 번 더 확인
  if ! curl -fsS http://127.0.0.1:8080/api/health >/dev/null || ! curl -fsS -o /dev/null http://127.0.0.1:8080/; then
    echo "[deploy] Caddy(127.0.0.1:8080)를 거친 응답이 없습니다: journalctl -u caddy -n 50" >&2
    return 1
  fi
  if ! systemctl is-active --quiet morning-brief-worker; then
    echo "[deploy] 워커가 실행 중이 아닙니다: journalctl -u morning-brief-worker -n 50" >&2
    return 1
  fi
  echo "[deploy] 완료: API·Caddy 응답과 워커 실행 확인"
  journalctl -u morning-brief-worker -n 3 --no-pager || true
}

main "$@"
exit
