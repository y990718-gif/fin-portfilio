# 홈서버 운영

가원의 홈서버에서 친구(김영웅)의 아침 경제 브리핑을 돌리는 방법이다. 홈서버 안 **LXD 컨테이너 `fin-brief`** 하나에 앱 전체(앞단 Caddy·API·워커·
뉴스 사진 저장소)가 들어 있다. 영웅은 개발 입문자라 서버(호스트·컨테이너·Tailscale·env 값·배포·로그)는 가원이 맡고,
영웅은 Claude Code 로 코드를 바꿔 PR 을 올린다.
**가원의 작업물(Docker 의 포트폴리오·관리 패널)에 영향을 주지 않는 것이 원칙**이다 → 아래 "가원 작업물과의 경계".

| 컨테이너 안에서 도는 것 | 하는 일 |
|---|---|
| `caddy` (systemd) | 앞단. `127.0.0.1:8080`. 화면(dist)은 직접 내보내고 `/api/*` 만 FastAPI 로. 압축(zstd·gzip, 장중 실시간 `/api/live` 는 빼고 바로 흘려보냄)·보안 헤더·털기 주소 404·접속 로그. 설정은 레포 `infra/home-server/Caddyfile` |
| `morning-brief-api` (systemd) | FastAPI. `127.0.0.1:8000` 에서 `/api/*` (Caddy 없이 띄울 때를 위해 화면 서빙도 남겨 둠). 장중 실시간은 앱이 열려 있을 때만 Yahoo 스트림 하나에 붙어 `/api/live`(SSE)로 나눔. 상태: `/api/live/status` |
| `morning-brief-worker` (systemd) | `BRIEF_CRON`(기본 평일 07:30) 브리핑 · `REMIND_CRON`(기본 매일 08:00) 내일 일정 알림 · `WATCH_CRON`(기본 07~23시 매시 5분) 긴급 이슈 감시. 모두 KST |
| `garage` (systemd) | 뉴스 대표 사진 저장소(S3 호환). 컨테이너 안 `127.0.0.1:3900` 에만 열림 |
| GitHub Actions 러너 (`github-runner` 사용자, 라벨 `fin-brief`) | `main` 에 머지되면 `deploy.sh` 실행. **아직 등록 전**이라 그동안은 가원이 수동 배포 (아래 "평소 운영") |

```
아이폰 ──HTTPS──> https://fin-brief.tailbc6588.ts.net   (fin-brief 안 Tailscale Funnel, 브리핑 전용 tailnet)
                   └─> Caddy 127.0.0.1:8080 ─┬─ 화면(apps/web/dist) 직접
                                             └─ /api/* ─> FastAPI 127.0.0.1:8000

fin-brief ──인터넷만──> MongoDB Atlas(친구 계정) · OpenAI · 시세·뉴스 · Apple 푸시
          (집 LAN·호스트·tailnet·가원 Docker 망으로는 나갈 수 없다)
```

## 가원 작업물과의 경계

선의로 빌려준 자원이라 가원 쪽(Docker 의 `control-*`·`portfolio-*`, 집 LAN, 가원 tailnet)에 영향을 주면 안 된다.

| 항목 | 어떻게 막았나 |
|---|---|
| 데이터 | 친구 MongoDB Atlas(친구 조직)만 쓴다. 가원 포트폴리오 MongoDB·MinIO 와 무관 |
| 네트워크 | 망 ACL `fin-brief`: 사설망·호스트·tailnet·Docker 망으로 나가는 것 차단, 들어오는 것은 DHCP 응답만 |
| CPU·디스크 | `raw.lxc: lxc.cgroup2.cpu.weight = 10`(가원 쪽 100), `limits.disk.priority=0`(I/O 가중치 10). 바쁠 때 가원 쪽이 먼저 쓴다 |
| 메모리 | `limits.memory=2GiB` hard. 넘치면 컨테이너 안에서만 프로세스가 죽는다 |
| 디스크 용량 | LXD 저장소가 30GiB 고정 파일(`/var/snap/lxd/common/lxd/disks/default.img`)이라 다 차도 호스트 디스크는 그대로 |
| 비용 | `OPENAI_API_KEY` 는 가원 키를 쓴다. 가원이 선의로 부담하기로 했다 (크레딧 충분). 월 한도는 가원 OpenAI 프로젝트에서 |
| 주소·tailnet | 브리핑 전용 tailnet `tailbc6588`(가원 GitHub 계정 `wongakim-99` 로 관리). 가원 포트폴리오 tailnet(`tail7c7524`)·호스트 포트를 쓰지 않는다 |

확인(2026-11-29): 컨테이너에서 가원 포트폴리오 MongoDB(27017)·MinIO(9000)·관리 패널(4000)·Postgres(5432),
호스트 SSH(브리지·LAN), 공유기, gawon-dev(tailnet) 로의 연결이 모두 막힌다.

```bash
# 같은 확인을 다시 할 때 (호스트에서). "막힘" 이 나와야 한다
lxc exec fin-brief -- timeout 3 bash -c '</dev/tcp/<가원 컨테이너 IP>/<포트>' && echo 열림 || echo 막힘
cat /sys/fs/cgroup/lxc.payload.fin-brief/cpu.weight   # 10
```

## 접속

영웅은 인프라를 몰라도 된다. Tailscale 을 포함한 서버 일은 가원이 한다.

- 가원(Mac): `ssh homeserver lxc exec fin-brief -- bash` 로 들어간다 (root).
- 컨테이너는 **브리핑 전용 tailnet `tailbc6588`** 에 있다. 가원 포트폴리오 tailnet(`tail7c7524`, gwinvade99)과
  다른 계정(가원 GitHub `wongakim-99`)으로 만들어서 서로 보이지 않는다. 관리 화면: 그 GitHub 계정으로
  https://login.tailscale.com/admin/machines . `--ssh` 로 켜 두었으므로 그 tailnet 에 기기를 추가하면 `ssh root@fin-brief` 도 된다.
- 해야 할 것: 관리 화면 → `fin-brief` → **Disable key expiry** (안 하면 180일 뒤 공개 주소가 끊긴다).

## 처음 한 번 (컨테이너 안)

### 1. 도구 설치

```bash
apt-get update && apt-get install -y git curl ca-certificates sudo
curl -LsSf https://astral.sh/uv/0.9.26/install.sh | env UV_INSTALL_DIR=/usr/local/bin sh   # uv (CI 와 같은 버전)
curl -fsSL https://deb.nodesource.com/setup_22.x | bash - && apt-get install -y nodejs  # Node 22
corepack enable                                                                          # pnpm
curl -fsSL https://tailscale.com/install.sh | sh                                         # Tailscale (접속용)

# Caddy (앞단). 공식 패키지 저장소. 설정 파일은 deploy.sh 가 레포의 Caddyfile 로 넣는다
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/gpg.key | gpg --dearmor -o /usr/share/keyrings/caddy-stable-archive-keyring.gpg
curl -1sLf https://dl.cloudsmith.io/public/caddy/stable/debian.deb.txt -o /etc/apt/sources.list.d/caddy-stable.list
apt-get update && apt-get install -y caddy
```

### 2. 서비스 사용자와 코드

```bash
useradd --system --create-home --home-dir /var/lib/morning-brief --shell /usr/sbin/nologin morning-brief
mkdir -p /opt/morning-brief /opt/morning-brief-python
chown morning-brief:morning-brief /opt/morning-brief /opt/morning-brief-python
sudo -u morning-brief git clone https://github.com/y990718-gif/fin-portfilio.git /opt/morning-brief
```

### 3. 환경 파일

항목은 저장소 루트의 `.env.example` 과 같다.

```bash
mkdir -p /etc/morning-brief
chown root:morning-brief /etc/morning-brief && chmod 750 /etc/morning-brief   # 러너 사용자는 폴더 안도 못 본다
cp /opt/morning-brief/.env.example /etc/morning-brief/app.env
chown root:morning-brief /etc/morning-brief/app.env
chmod 640 /etc/morning-brief/app.env   # root 와 서비스 사용자만 읽는다. 러너 사용자는 못 읽는다

# 비밀값 입력 도우미 설치 (한 번)
install -m 700 -o root -g root /opt/morning-brief/infra/home-server/morning-brief-env.sh /usr/local/sbin/morning-brief-env
```

- **비밀값(`MONGODB_URI`, `OPENAI_API_KEY`, `VAPID_SUBJECT`)은 5단계에서 서비스를 등록한 뒤 `morning-brief-env` 로 넣는다.**
  입력이 화면에 보이지 않고, 모양을 검사한 뒤 작은따옴표로 감싸 저장하고, 서비스를 재시작해 상태까지 보여 준다. 엔터만 치면 기존 값을 둔다.
  가원은 Mac 에서 `ssh -t homeserver lxc exec fin-brief -- morning-brief-env` 로도 실행할 수 있다.
- 그 밖의 값(`MONGODB_DB`, `BRIEF_CRON`, `OPENAI_MODEL` 등)은 `nano /etc/morning-brief/app.env` 로 고친다.
  공백이나 `&` 가 든 값은 작은따옴표로 감싼다(`BRIEF_CRON='30 7 * * mon-fri'`).
- `MONGODB_URI` 는 아래 4단계의 **서버 전용 사용자**로 만든다.
- `MONGODB_DB=morning_brief` (로컬 개발용 `morning_brief_dev` 와 나눈다)
- `OPENAI_API_KEY` 는 가원 OpenAI 계정의 서버 전용 키를 쓴다 (가원이 선의로 부담). OpenAI 프로젝트에 월 사용 한도를 건다.
- `VAPID_PUBLIC_KEY`·`VAPID_PRIVATE_KEY` 는 5단계에서 만든다. **한 번 정하면 바꾸지 않는다.** 바꾸면 모든 기기가 알림을 다시 켜야 한다.
- `WEB_DIST` 는 적지 않는다. 서비스 파일이 넣는데, env 파일에 빈 줄로라도 있으면 그 값이 이긴다.

### 4. MongoDB Atlas

- **Network Access** 는 `0.0.0.0/0`(어디서나 접속)으로 열려 있다(가원 설정). 집 공인 IP 가 바뀌어도
  끊기지 않게 하려는 것이다. 그래서 **DB 사용자 비밀번호가 유일한 방어선**이다.
- 서버 전용 사용자를 따로 만든다: Atlas → **Database & Network Access → Database Users →
  Add New Database User** → Password(자동 생성, 길게) → **Specific Privileges** → `readWrite` @ `morning_brief`.
- 클러스터를 만들 때 생긴 빠른 설정 사용자(Atlas Admin 권한)는 서버에 넣지 않는다.
- 새 사용자의 연결 문자열은 `morning-brief-env` 로 넣는다.

### 5. 서비스 등록과 첫 배포

```bash
cp /opt/morning-brief/infra/home-server/morning-brief-*.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable morning-brief-api morning-brief-worker
bash /opt/morning-brief/infra/home-server/deploy.sh

# 알림 키를 만들어 app.env 에 붙여 넣기
sudo -u morning-brief /opt/morning-brief/apps/api/.venv/bin/morning-brief vapid-keys
nano /etc/morning-brief/app.env

# 비밀값 입력 → 서비스 재시작 → API·워커 상태 확인까지 한 번에
morning-brief-env
```

### 6. 자동 배포 러너

- 러너는 컨테이너 안 `github-runner` 사용자로 돌고 라벨은 `fin-brief` 다. 프로그램(2.338.1)은 `/opt/actions-runner` 에
  설치돼 있고 등록만 하면 된다.
- **등록 토큰은 레포 주인만 발급할 수 있다**: GitHub 레포 → Settings → Actions → Runners → New self-hosted runner
  → Linux, x64. Download 절은 건너뛰고 Configure 절의 `--token` 값만 복사한다(1시간 유효).

```bash
cd /opt/actions-runner
sudo -u github-runner ./config.sh --unattended --url https://github.com/y990718-gif/fin-portfilio \
  --token <복사한 토큰> --name fin-brief --labels fin-brief
./svc.sh install github-runner
./svc.sh start
./svc.sh status        # active (running)
```

  Runners 화면에 `fin-brief` 가 초록 Idle 로 보이면 등록된 것이다. 친구가 접속하기 어려우면 토큰을 1시간 안에 가원에게
  1:1 로 보내 가원이 `ssh homeserver lxc exec fin-brief -- …` 로 같은 명령을 실행한다.
- 러너에게 허용된 root 권한은 래퍼 하나뿐이다 (`/etc/sudoers.d/`):
  `github-runner ALL=(root) NOPASSWD: /usr/local/sbin/morning-brief-deploy`
  래퍼 내용은 `exec bash /opt/morning-brief/infra/home-server/deploy.sh` 한 줄이고 root 소유다.

### 7. 레포 주인이 꼭 할 보안 설정

GitHub 레포 → **Settings → Actions → General → Fork pull request workflows from outside collaborators**
→ **Require approval for all outside collaborators** 로 바꾼다.

공개 레포라 누구나 fork 로 PR 을 올릴 수 있고, PR 안에서 워크플로 파일을 고쳐 이 서버의 러너(`fin-brief`)를
지정할 수 있다. 승인 없이 돌면 모르는 사람의 코드가 집 회선에서 실행된다. **외부인 PR 의 "Approve and run"
요청이 오면 누르지 말고 가원에게 먼저 보여 준다.** 배포 워크플로(`deploy.yml`)에 `pull_request` 트리거를
넣지 않는 것도 같은 이유다.

## 부하와 한계 (2026-11-29 실측)

공개 주소의 병목은 서버가 아니라 **Tailscale Funnel 통로**다. Funnel 은 대역폭 한도가 있다고만 밝히고 숫자는 공개하지 않아 직접 쟀다.

| 구간 | 실측 | 비고 |
|---|---|---|
| 집 인터넷 | 다운 약 441Mbps · 업 약 386Mbps | 컨테이너에서 Cloudflare 속도 시험 |
| Funnel (공개 주소) | 연결 하나 약 4.6Mbps, 여러 연결 합계 약 14~16Mbps | 집 업로드의 4% 수준. 새 연결을 한꺼번에 많이 열면 더 느려짐 |
| 컨테이너 안 Caddy | 첫 화면 HTML 초당 2,760건, JS 묶음 초당 1,763건 | 동시 20, 같은 컨테이너에서 |
| API (`/api/briefings/latest`) | 초당 약 107건 (중앙 14ms) | Atlas 왕복이 대부분. 무료(M0) 처리량 한도 있음 |
| 실시간 연결(SSE) 50개 | API 메모리 152 → 153MB, 호스트 부하 그대로 | 51번째는 503 (`live.MAX_CLIENTS`) |

**한 사람이 쓰는 양**

- 처음 열 때: HTML·JS·CSS·API 약 123KB + 뉴스 사진 4장 약 170KB ≈ 300KB. JS·CSS·사진은 1년 캐시라 다시 열 때는 API 약 10KB
- 실시간: 지표 한 건 약 125바이트, Yahoo 가 지표마다 약 5초 간격으로 보냄 → 평소 2~3kbps, 18개가 매초 모두 바뀌어도 약 18kbps

**동시에 몇 명까지**

- 같은 순간에 처음 여는 사람: 10명이면 중앙 1.2초(가장 늦은 사람 1.5초), 20명이면 중앙 1.6초(가장 늦은 사람 4.5초). 공개 주소로 잰 값
- 실시간을 보고 있는 사람: 상한 50명. 50명 × 18kbps = 0.9Mbps 로 Funnel 합계의 6% 라 대역폭은 넉넉하다
- 하루 양: 1,000번 처음 열어도 약 300MB. 하루 양보다 "같은 순간에 몰리는 것"이 한계다

**더 필요해지면**

1. 실시간 상한(`MAX_CLIENTS`)은 메모리로 보면 크게 올려도 된다. Funnel 합계 15Mbps 안에서 대략 수백 명까지
2. 처음 여는 사람이 몰리는 게 문제면 공개 통로를 Funnel 대신 Cloudflare Tunnel 등으로 바꿔 집 업로드(386Mbps)를 쓰는 방법이 있다 (가원 결정, 망 구성 변경)
3. 컨테이너는 CPU 2개·메모리 2GB 상한에 `cpu.weight 10` 이라, 바쁠 때는 가원의 다른 서비스에 CPU 를 먼저 양보한다

## 평소 운영

```bash
# 배포: PR 이 main 에 머지되면 GitHub Actions "배포" 워크플로가 자동으로 한다 (러너 등록 뒤).
#       러너 등록 전에는 머지 뒤 가원 Mac 에서 아래처럼 배포하고, Actions 에 queued 로 남은 배포 실행은 취소한다.
#       레포의 deploy.sh 를 흘려 넣으므로 deploy.sh 를 바꾼 PR 도 새 버전으로 돈다.
#   ssh homeserver 'lxc exec fin-brief -- bash -s' < infra/home-server/deploy.sh
#       다시 배포하려면 Actions → 배포 → Run workflow, 또는 컨테이너 안에서:
bash /opt/morning-brief/infra/home-server/deploy.sh

# 로그
journalctl -u morning-brief-worker -f        # 아침 생성 로그, 다음 실행 시각
journalctl -u morning-brief-api -n 100
journalctl -u caddy -n 50 -o cat             # 접속 로그 (JSON). 털기 주소는 status 404 로 남는다

# Caddy 설정만 바꿨을 때 (배포 없이)
caddy validate --config /opt/morning-brief/infra/home-server/Caddyfile --adapter caddyfile \
  && install -m 644 /opt/morning-brief/infra/home-server/Caddyfile /etc/caddy/Caddyfile && systemctl reload caddy

# 지금 한 번 만들기 (알림까지 보냄. 알림 없이: run --no-push)
sudo -u morning-brief bash -c 'set -a; . /etc/morning-brief/app.env; set +a; \
  /opt/morning-brief/apps/api/.venv/bin/morning-brief run'

# 지난 브리핑에 키워드·한 줄 결론·뉴스 분류(GPT 요금)와 뉴스 사진 채우기. 이미 채운 것은 건너뛴다
sudo -u morning-brief bash -c 'set -a; . /etc/morning-brief/app.env; set +a; \
  /opt/morning-brief/apps/api/.venv/bin/morning-brief backfill --limit 60'   # 미리보기: --dry-run --limit 1

# 히트맵·시장 심리·일정을 지금 새로 받기 (GPT·알림 없음). 같은 형태로 watch(긴급 이슈 한 번), remind(내일 일정 알림 한 번),
#   history --ticker 005930.KS (새 지표의 지난 종가 채우기. 이미 있는 날은 그대로)
sudo -u morning-brief bash -c 'set -a; . /etc/morning-brief/app.env; set +a; \
  /opt/morning-brief/apps/api/.venv/bin/morning-brief refresh'
```

- 긴급 이슈 감시는 처음 돌 때 그때까지 있던 기사를 본 것으로만 적고 알리지 않는다. 그다음 회차부터 새 기사만 본다.
- 알림이 너무 잦으면 `app.env` 의 `WATCH_CRON` 을 늘리거나(예: `'5 8-22/2 * * *'`) 비워서 끄고 워커를 재시작한다.

아이폰에서는 `https://fin-brief.tailbc6588.ts.net` 을 Safari 로 열어 홈 화면에 추가한다.

## 호스트 쪽 구성 (가원 관리)

| 항목 | 값 |
|---|---|
| 컨테이너 | LXD `fin-brief` 하나, Ubuntu 24.04, CPU 2 / RAM 2GiB / 디스크 20GiB, CPU 가중치 10·I/O 가중치 10 |
| 컨테이너 망 | `10.200.0.0/24`. 집 LAN·호스트·tailnet 차단, 인터넷만 허용 |
| 공개 주소 | `https://fin-brief.tailbc6588.ts.net` — `fin-brief` 안 Tailscale Funnel(브리핑 전용 tailnet). 호스트 포트 없음 |

### 컨테이너 만들기 (호스트, sudo)

1. LXD 초기화 (`lxd init --preseed`): `lxdbr0` 는 `ipv4.address=10.200.0.1/24`, `ipv4.nat=true`, `ipv6.address=none`.
   저장소 `default` 는 btrfs 30GiB, default 프로필은 root + eth0.
2. 망 ACL `fin-brief` — 사설망·tailnet·호스트를 막고 인터넷만 연다:

   ```bash
   lxc network acl create fin-brief
   lxc network acl rule add fin-brief egress action=reject destination=192.168.0.0/16,172.16.0.0/12,100.64.0.0/10,169.254.0.0/16,224.0.0.0/4
   lxc network acl rule add fin-brief egress action=reject destination=10.0.0.0/9,10.128.0.0/10,10.192.0.0/13,10.201.0.0/16,10.202.0.0/15,10.204.0.0/14,10.208.0.0/12,10.224.0.0/11
   lxc network acl rule add fin-brief egress action=reject protocol=tcp destination=10.200.0.1/32 destination_port=1-52,54-65535
   lxc network acl rule add fin-brief egress action=reject protocol=udp destination=10.200.0.1/32 destination_port=1-52,54-66,68-65535
   lxc network acl rule add fin-brief egress action=allow
   lxc network acl rule add fin-brief ingress action=allow protocol=udp source=10.200.0.1/32 source_port=67 destination_port=68   # DHCP 응답
   lxc network set lxdbr0 security.acls=fin-brief
   ```

3. 호스트 UFW (INPUT·FORWARD 기본 DROP):

   ```bash
   sudo ufw allow in on lxdbr0 to any port 67 proto udp
   sudo ufw allow in on lxdbr0 to 10.200.0.1 port 53
   sudo ufw route allow in on lxdbr0 out on enp0s31f6
   sudo ufw route allow in on lxdbr0 out on wlp0s20f3
   ```

4. 컨테이너:

   ```bash
   lxc init ubuntu:24.04 fin-brief -c limits.cpu=2 -c limits.memory=2GiB -c limits.memory.enforce=hard \
     -c limits.processes=4096 -c boot.autostart=true -c security.idmap.isolated=true -d root,size=20GiB \
     -c limits.disk.priority=0 -c raw.lxc="lxc.cgroup2.cpu.weight = 10"   # 바쁠 때 가원 쪽이 먼저
   lxc config device override fin-brief eth0 ipv4.address=10.200.0.10
   lxc config device add fin-brief tun unix-char source=/dev/net/tun path=/dev/net/tun   # 컨테이너 안 Tailscale 용
   lxc start fin-brief
   ```

5. 공개 주소: 아래 "공개 주소 (브리핑 전용 tailnet)".
6. 컨테이너 안에서 위 "처음 한 번" 1~6단계를 진행하고, 시간대는 `Asia/Seoul` 로 둔다.

차단 확인(2026-10-26): 컨테이너에서 공유기·호스트 LAN IP:22·`10.200.0.1:22/8090`·tailnet 관리 패널·도커 망으로는
연결되지 않고, OpenAI·Atlas·Yahoo·Apple 푸시는 응답한다.

되돌리기: `lxc delete -f fin-brief` → `lxc network unset lxdbr0 security.acls`
→ `lxc network acl delete fin-brief` → `sudo ufw status numbered` 로 위 규칙을 찾아 지운다.

### 공개 주소 (브리핑 전용 tailnet)

브리핑은 가원 서비스(`gawon-dev.tail7c7524.ts.net`)와 **다른 tailnet·다른 호스트 이름**으로 나간다. 같은 이름에 포트만
달리 쓰면 쿠키·저장 비밀번호가 포트를 구분하지 않아 가원 쪽 것이 브리핑 화면으로 넘어갈 수 있고, 가원 tailnet 에
두면 브리핑 컨테이너가 가원 기기와 같은 망에 놓이기 때문이다.

```bash
# 호스트에서. 링크는 시크릿 창에서 가원 GitHub(wongakim-99)로 로그인해 승인한다 (포트폴리오 계정 gwinvade99 가 아니다)
lxc exec fin-brief -- tailscale up --ssh --hostname=fin-brief
lxc exec fin-brief -- tailscale funnel --bg http://127.0.0.1:8080   # Caddy
# 처음 한 번 "Funnel is not enabled" 링크가 나오면 같은 계정으로 열어 Enable Funnel (HTTPS 인증서도 함께 켜진다)
```

지나온 길: 2026-11-28 호스트 Funnel `:10000` → 같은 날 가원 tailnet 의 임시 컨테이너 `fin-edge`(`morning-brief`)
→ 2026-11-29 지금 구성. `fin-edge`·호스트 `127.0.0.1:8100` 중계는 지웠다. 같은 날 Funnel 대상을 FastAPI(8000)에서
Caddy(8080)로 바꿨다 (압축·보안 헤더·털기 주소 404 를 앱 밖에서 맡기려고).

### 사진 저장소 (`fin-brief` 안 Garage)

뉴스 대표 사진을 두는 S3 호환 저장소. 앱과 같은 컨테이너 안에서 `127.0.0.1:3900` 으로만 열린다.
2026-11-28 에 별도 컨테이너 `fin-storage` 로 만들었다가, 친구 몫을 인스턴스 하나로 모으려고 2026-11-29 에
데이터째 옮기고 `fin-storage` 와 그 ACL 규칙은 지웠다.

1. 설치 (컨테이너 안, root): 공식 배포처의 단일 실행 파일.

   ```bash
   curl -fsSL -o /usr/local/bin/garage \
     https://garagehq.deuxfleurs.fr/_releases/v2.1.0/x86_64-unknown-linux-musl/garage
   echo "543b0414d1464ab855ebe9b843938a5e5361fd24436891ce3dff9e03d02839d8  /usr/local/bin/garage" | sha256sum -c -
   chmod 755 /usr/local/bin/garage
   useradd --system --home-dir /var/lib/garage --shell /usr/sbin/nologin garage
   mkdir -p /var/lib/garage/meta /var/lib/garage/data && chown -R garage:garage /var/lib/garage
   ```

   `/etc/garage.toml` (root:garage 640): `replication_factor = 1`, `db_engine = "sqlite"`,
   `rpc_bind_addr = "127.0.0.1:3901"`, `[s3_api] api_bind_addr = "127.0.0.1:3900"`, `s3_region = "garage"`,
   `[admin] api_bind_addr = "127.0.0.1:3903"`. `rpc_secret`·`admin_token` 은 `openssl rand` 로 만들어 파일에만 둔다.
   서비스는 `/etc/systemd/system/garage.service` (User=garage, ProtectSystem=strict, ReadWritePaths=/var/lib/garage).

2. 저장 공간·버킷·앱 키 (처음 한 번):

   ```bash
   garage -c /etc/garage.toml status                        # 노드 ID 확인
   garage -c /etc/garage.toml layout assign -z home -c 8G <노드ID>
   garage -c /etc/garage.toml layout apply --version 1
   garage -c /etc/garage.toml bucket create news-images
   garage -c /etc/garage.toml key create fin-brief-app      # Key ID·Secret key 가 한 번 나온다
   garage -c /etc/garage.toml bucket allow --read --write news-images --key fin-brief-app
   ```

   나온 키는 `/etc/morning-brief/app.env` 에만 넣는다 (`S3_ENDPOINT='127.0.0.1:3900'`, `S3_ACCESS_KEY`,
   `S3_SECRET_KEY`, `S3_BUCKET='news-images'`, `S3_REGION='garage'`). 채팅·문서에 붙이지 않는다.
   설정 후 `systemctl restart morning-brief-api morning-brief-worker`.

3. 확인: `garage -c /etc/garage.toml bucket info news-images` (2026-11-29 기준 97장, 2.8MiB).

되돌리기: `systemctl disable --now garage` → `app.env` 의 `S3_*` 줄 삭제 후 서비스 재시작
(사진 없이 브리핑은 그대로 만들어진다).

### main 첫 머지 순서

1. 컨테이너 `app.env` 에 `MONGODB_URI`(서버 전용 사용자), `OPENAI_API_KEY`, `VAPID_SUBJECT` 를 채운다.
2. `systemctl restart morning-brief-api morning-brief-worker` → `curl -fsS 127.0.0.1:8000/api/health` 와 워커 active 확인.
3. 러너 등록(6단계) → PR 머지 → Actions "배포" 성공 확인.

`deploy.sh` 가 워커 실행 여부까지 검사하므로 env 를 먼저 채워야 첫 자동 배포가 성공한다.
