# AGENTS.md

이 저장소에서 작업하는 AI 코딩 에이전트(Claude Code, Codex 등)를 위한 안내서입니다.
도구별 진입 파일(`CLAUDE.md`)은 이 파일을 불러오기만 합니다. **규칙을 고칠 때는 이 파일을 고칩니다.**

## 프로젝트 개요

**아침 경제 브리핑**: 은행 취업을 준비하는 사용자를 위해 평일 아침마다 경제 뉴스·증시·환율을 모아
GPT(OpenAI)로 요약하고, MongoDB에 쌓아 아이폰 홈 화면 앱(PWA)으로 보여 주며 알림을 보내는 서비스입니다.
기획은 [PLAN.md](PLAN.md), 사용법은 [README.md](README.md), 서버는 [infra/home-server/README.md](infra/home-server/README.md)를 보세요.

- 저장소: https://github.com/y990718-gif/fin-portfilio (레포 이름의 철자는 `portfilio`가 맞습니다)
- 구조: 모노레포. `apps/api`(Python·FastAPI) + `apps/web`(React PWA)
- 실행: 홈서버 LXD 컨테이너 `fin-brief`의 워커가 평일 07:30 KST(`BRIEF_CRON`)에 브리핑을 만들고 알림을 보냅니다.
  같은 워커가 매일 08:00(`REMIND_CRON`)에 내일 일정을, 07~23시 매시(`WATCH_CRON`)에 긴급 이슈를 알립니다.
- 공개 주소: `https://fin-brief.tailbc6588.ts.net` (가원 홈서버의 브리핑 전용 Tailscale 망 → 컨테이너 안 Caddy → FastAPI)
- 배포: `main`에 머지되면 배포 워크플로가 돕니다. **자동 배포 러너가 아직 등록되지 않아서** 지금은 머지 뒤 가원이 서버에서 수동으로 배포합니다.
- 데이터: MongoDB Atlas `morning_brief` DB. 뉴스 사진은 컨테이너 안 Garage(`127.0.0.1:3900`)

## 사용자와 소통하기

- 사용자에게 하는 말과 문서는 **한국어**로 씁니다.
- 사용자(영웅)는 개발 입문자입니다. 전문 용어는 쉽게 풀어서 설명하고, 사용자가 직접 해야 하는 일은 클릭할 위치까지 단계별로 안내합니다.
- 실행·검사 명령은 에이전트가 직접 돌리고 결과를 쉬운 말로 알려 줍니다. 확인하지 않은 것을 됐다고 말하지 않습니다.

## 역할 나누기

| 누가 | 맡는 일 |
|---|---|
| 사용자(김영웅) | 기획, 화면·문구, 뉴스 출처·지표·요약 항목 정하기. Claude Code에게 말로 요청하고 PR을 확인합니다 |
| 홈서버 주인·개발 도우미(김가원) | 홈서버 호스트·LXD 컨테이너·Tailscale·Caddy·Garage, 서버 env 값, 배포·로그, DB 구조, CI·배포 워크플로 |

- 서버(컨테이너·Tailscale·서버 env)는 영웅이 직접 만지지 않습니다. 필요하면 가원에게 부탁하도록 안내합니다.
- 홈서버는 가원의 것이고, 브리핑은 그 안의 컨테이너 하나를 빌려 씁니다. **가원의 다른 서비스(Docker 포트폴리오·관리 패널)에 영향을 주는 변경은 하지 않습니다.**
  컨테이너 밖 호스트 포트·가원 tailnet·가원 DB를 쓰지 않습니다 (자세한 경계는 서버 문서).
- 아래 [먼저 확인받을 것](#먼저-확인받을-것)에 해당하는 변경은 바로 하지 말고, 이유를 설명한 뒤 가원에게 확인받도록 안내합니다.

## 작업 순서

1. `git pull`로 최신 `main`을 받고 브랜치를 만듭니다 (`<type>/<이름>`, 예: `feat/bank-stocks`).
2. 화면을 크게 바꾸거나 새 아이콘이 필요하면 **시안부터** 만듭니다. Claude Code에서는 Claude Design 캔버스(Artifact의 Design 타입)에
   모바일·태블릿·PC·넓은 PC 시안과 에셋 시트를 먼저 그리고, 시안대로 코드에 옮깁니다. 숫자는 실제 서버 데이터를 씁니다.
3. 코드를 고치고 **주석을 남깁니다** ([주석](#주석) 참고).
4. `pnpm check`를 돌리고, 화면을 바꿨다면 [화면 확인](#화면-확인)을 합니다.
5. 논리 단위로 나눠 커밋합니다 (예: api → web → docs). 각 커밋 상태에서도 `pnpm check`가 통과해야 합니다.
6. 사용자가 요청하면 브랜치에 푸시하고 PR을 올립니다. PR 본문은 `.github/pull_request_template.md` 순서를 따릅니다.
7. CI가 초록이면 사용자에게 알리고, **머지(= 배포)는 사용자가 하라고 했을 때만** 합니다.
8. 끝나면 Notion 작업일지를 씁니다 (아래).

## 필수 규칙: 작업 내용은 항상 Notion에 정리한다

작업을 마칠 때마다(파일을 바꾸거나, 커밋·푸시하거나, 설정을 바꾼 경우) 사용자의 Notion 데이터베이스 **"아침 경제 브리핑"**에 작업일지를 남깁니다.

| 항목 | 값 |
|---|---|
| 데이터베이스 | 아침 경제 브리핑 (사용자의 개인 페이지) |
| URL | https://app.notion.com/p/91b4fefbf0964625b7429c61d282e24b |
| 데이터 소스 | `collection://38d7ac18-71de-41df-816f-0defa99512b3` |

**페이지 작성 방법**
- 속성
  - `제목`: `[작업일지] YYYY-MM-DD 작업 요약 한 줄` (예: `[작업일지] 2026-10-26 AGENTS.md·CLAUDE.md 추가`)
  - `날짜`: 작업한 날 (KST)
  - `유형`: `작업일지` (앱이 자동으로 올리는 매일 브리핑은 `브리핑`. 이 값은 절대 쓰지 않습니다)
- 본문 구성
  1. **한 일**: 무엇을 왜 했는지
  2. **바뀐 파일**: 파일 이름과 바뀐 내용 한 줄씩
  3. **커밋**: 커밋 해시와 메시지 (커밋했다면)
  4. **결정한 것**: 사용자와 정한 방향, 선택한 이유
  5. **남은 일**: 다음에 할 일, 사용자가 직접 해야 하는 일
- 같은 날 같은 주제로 작업을 이어서 했다면 새 페이지를 만들지 말고 그날 작업일지에 내용을 덧붙입니다.
- 이 데이터베이스의 `브리핑` 페이지는 앱이 만든 결과물입니다. 사용자가 요청하지 않으면 고치거나 지우지 않습니다.
- Notion 도구가 없거나 이 데이터베이스가 열리지 않으면(다른 사람의 Notion 계정이 연결된 경우 404), 그렇다고 알리고
  위 형식대로 정리한 작업일지를 대화에 남겨서 사용자가 붙여넣을 수 있게 합니다.

## 코드 구조

| 경로 | 역할 |
|---|---|
| `apps/api/src/morning_brief/collect/market.py` | 시세 수집 (yfinance). 지표 추가는 `TICKERS`에 |
| `apps/api/src/morning_brief/collect/news.py` | 뉴스 RSS 수집. 출처 추가는 `FEEDS`에 |
| `apps/api/src/morning_brief/summarize.py` | GPT 요약. 말투·규칙은 `SYSTEM_PROMPT`, 항목은 `BriefingDraft`(키워드·한 줄 결론·뉴스 분류, 공부 탭의 필기 개념 `concepts`·확인 퀴즈 `quiz`·꼬리 질문 포함). 필기 테마는 `StudyTopic` |
| `apps/api/src/morning_brief/images.py` | 뉴스 대표 사진을 받아 640px WebP 로 줄여 서버 컨테이너 안 Garage(`127.0.0.1:3900`)에 저장, `/api/images/` 로 내보냄 |
| `apps/api/src/morning_brief/backfill.py` | 지난 브리핑에 나중에 생긴 항목(키워드·결론·분류·공부 항목·사진)을 채우는 `morning-brief backfill` |
| `apps/api/src/morning_brief/collect/heatmap.py` | 나스닥 100 히트맵 (Nasdaq 공식 API: 시가총액·등락률·업종) |
| `apps/api/src/morning_brief/collect/sentiment.py` | 시장 심리: CNN 공포·탐욕 지수와 세부 지표 7개 (비공식 주소라 막히면 그 칸만 비움). VIX 는 `market.py` 의 `TICKERS` |
| `apps/api/src/morning_brief/collect/events.py` | 일정. `FOMC_DECISION_DAYS`·`BOK_DECISION_DAYS`(공식 일정표를 옮겨 적음, 새해 일정이 나오면 이어 적기), 실적 챙길 기업은 `WATCHLIST`. 생중계·IR 주소는 `FED_LIVE_URL`·`IR_PAGES`(기업을 추가하면 IR 주소도), API 가 내보낼 때 `with_watch` 로 붙임 |
| `apps/api/src/morning_brief/issues.py` | 내일 일정 알림(`remind_tomorrow`)과 긴급 이슈 감시(`run_watch`, 고르는 기준은 `WATCH_PROMPT`) |
| `apps/api/src/morning_brief/pipeline.py` | 한 번 실행: 수집(시세·뉴스·히트맵·일정) → 요약 → DB 저장 → 알림(·Notion) |
| `apps/api/src/morning_brief/live.py` | 장중 실시간 시세: Yahoo 스트림 하나를 받아 `/api/live`(SSE)로 나눠 줌. 앱이 열려 있을 때만 연결, 동시 접속 상한 `MAX_CLIENTS` |
| `apps/api/src/morning_brief/store.py` · `db.py` | MongoDB 읽기·쓰기, 컬렉션과 인덱스 |
| `apps/api/src/morning_brief/api/routes.py` | 앱이 부르는 API (`/api/...`) |
| `apps/api/src/morning_brief/push.py` · `worker.py` | 아이폰 알림 발송, 예약 실행(브리핑·일정 알림·긴급 이슈 감시) |
| `apps/api/src/morning_brief/notion.py` | (선택) Notion 게시. `NOTION_*` 값이 있을 때만 |
| `apps/web/src/components/BriefingView.tsx` | AI 브리핑 화면. 오늘 시세 → 한눈에 → 분야별 한 줄(결론 + 관련 시세, 근거는 접기) → 뉴스, 넓은 화면은 오른쪽에 공부 카드 단 |
| `apps/web/src/components/QuoteBoard.tsx` · `lib/market.ts` | 오늘 시세(국내·해외·환율·금리·원자재 탭 + 값·등락폭·등락률 카드)와 전체 시세 표. 탭에 넣을 지표는 `BOARDS`에 |
| `apps/web/src/lib/live.ts` | 실시간 연결(EventSource) 하나를 화면 부품이 나눠 쓰고, 화면이 숨겨지면 닫음. `withLive` 가 아침 값 위에 장중 값을 덮음 |
| `apps/web/src/components/SentimentPanel.tsx` | 시장 탭의 시장 심리 패널 (공포·탐욕 반원 게이지 · VIX · 세부 지표). 공포 파랑 · 탐욕 주황 (`--mood-*`) |
| `apps/web/src/components/Skeleton.tsx` · `Status.tsx` · `Illustration.tsx` | 불러오는 동안 뼈대 화면, 응답 지연·연결 끊김 오류 화면(직접 그린 그림)과 다시 시도 |
| `apps/web/src/components/Heatmap.tsx` · `lib/treemap.ts` | 나스닥 100 히트맵 (칸 넓이 = 시가총액, 색 = 등락률, 히트맵만 미국식 상승 초록·하락 빨강) |
| `apps/web/src/components/Icon.tsx` · `src/assets/` | 직접 그린 SVG 아이콘(`icons/`)과 로고(`brand/mark.svg`) |
| `apps/web/src/pages/StudyPage.tsx` · `lib/study.ts` | 공부 탭(은행 필기·면접): 필기 개념·면접 연습·확인 퀴즈·테마 노트·오답 노트. 한 일(읽음·퀴즈 답)은 `lib/study` 가 기기(localStorage)에 저장 |
| `apps/web/src/pages/` | 탭: AI 브리핑(`TodayPage`) · 공부 · 시장 · 이슈·일정(다음 일정·긴급 이슈와 알림 기준·월 달력·일정 목록, 발표 48시간 전부터 남은 시간·생중계/IR 바로가기) · 지난 브리핑(무한 스크롤·날짜로 찾기). 설정은 위쪽 막대의 아이콘 버튼(아래 탭은 다섯 칸까지) |
| `apps/web/src/lib/clock.ts` | 지금 시각이 필요한 화면(남은 날짜·다음 확인 시각·실시간 여부)용 `useNow`. 렌더 중에 `Date.now()` 를 직접 부르지 않는다 |
| `apps/web/src/lib/motion.ts` | 그래프·게이지 등장 움직임의 시작 시점(`useInView`)과 숫자 세기(`useCountUp`). 움직임 자체는 `styles.css` 맨 끝 `.reveal`·`m-*` 블록 |
| `apps/web/src/styles.css` | 색·글꼴·간격. 맨 위 변수만 바꾸면 전체에 반영 (히트맵 색은 `--hm-*`). 화면 폭 구간별 배치는 맨 아래 `@media` |
| `infra/home-server/` | 서버 컨테이너 설치·배포·운영 방법. `Caddyfile` 은 앞단(압축·보안 헤더·털기 주소 404, 화면 직접 서빙) |

### 브리핑에 항목을 추가할 때

1. `summarize.py`의 `BriefingDraft`에 필드를 추가합니다. `Field(description=...)`이 곧 GPT에게 주는 지시입니다.
2. `apps/web/src/lib/api.ts`의 `BriefingContent`에 같은 이름으로 추가합니다. **이미 쌓인 옛 브리핑에는 이 필드가 없으므로** `?`로 두고, 화면에서 없을 때를 처리합니다.
3. `BriefingView.tsx`에 섹션(`Kicker` + 아이콘)을, `markdown.py`(Notion용)에 같은 내용을 추가합니다.
   AI 가 쓴 글은 AI 브리핑 탭에, 수집한 숫자는 시장 탭에 둡니다.
4. `apps/api/tests/test_summarize.py`의 `_draft()`에 값을 넣고 `pnpm check`로 검사합니다.
5. 이미 쌓인 브리핑에도 채우려면 `summarize.write_extras`(저장된 내용만 읽혀 만드는 요약)에 같은 항목을 넣고,
   배포 뒤 서버에서 `morning-brief backfill --dry-run --limit 1` 로 확인한 다음 `backfill` 을 돌립니다(GPT 요금이 듭니다).

### 데이터 구조

MongoDB `morning_brief` DB 의 컬렉션 목록과 각 문서를 구분하는 키는 `apps/api/src/morning_brief/db.py` 맨 위에 있습니다.

- 필드 **추가**는 괜찮습니다. 이미 쌓인 옛 문서에는 새 필드가 없으니 읽는 쪽(API·화면)에서 없을 때를 처리합니다.
- 컬렉션·필드 **이름 바꾸기와 지우기**는 먼저 확인받습니다 (아래 "먼저 확인받을 것").
- 새 컬렉션을 만들면 `db.ensure_indexes`에 중복 방지 인덱스를 넣고 `db.py` 맨 위 목록에 한 줄 적습니다.

### 시세 지표를 추가할 때

1. `collect/market.py`의 `TICKERS`에 (그룹, 이름, 야후 티커, 소수점)을 넣습니다.
2. 오늘 시세 탭에서 보일 자리를 `apps/web/src/lib/market.ts`의 `BOARDS`에 정합니다. 넣지 않으면 수집 그룹을 따라 들어갑니다.
3. 한 탭에 다섯 개가 넘으면 태블릿·PC에서 카드가 두 줄이 됩니다. 넘기려면 화면을 먼저 확인합니다.
4. 배포 뒤 서버에서 `morning-brief history --ticker <티커>`로 지난 종가를 채웁니다. 매일 아침 수집은 그날 값 하나만 쌓아서,
   채우지 않으면 새 지표의 추이 그래프가 다 차기까지 한 달쯤 걸립니다. 이미 있는 날은 덮어쓰지 않습니다.

## 먼저 확인받을 것

- MongoDB 컬렉션·필드 **이름 바꾸기와 지우기**. 이미 쌓인 데이터와 앱이 어긋납니다. 필드 추가는 괜찮습니다.
- `push.py`의 허용 알림 주소 목록과 `store.py`의 기기 수 상한. 서버가 아무 주소로나 요청을 보내지 않게 막는 장치입니다.
- `infra/`, `.github/`, `.claude/settings.json`
- **`deploy.yml`에 `pull_request` 트리거를 넣는 것은 금지**입니다. 공개 레포라 fork PR 코드가 집 서버에서 돌게 됩니다. 외부인 PR의 워크플로 실행 승인 요청도 가원에게 먼저 보여 줍니다.
- 새 라이브러리 추가. 추가할 때는 `uv add`(apps/api) 또는 `pnpm --filter web add`로 하고 lock 파일을 같이 커밋합니다.
- GPT 모델(`OPENAI_MODEL`)이나 예약 시각(`BRIEF_CRON`·`REMIND_CRON`·`WATCH_CRON`) 변경. 긴급 이슈 기준(`WATCH_PROMPT`)을 느슨하게 바꾸는 것도 알림이 쏟아질 수 있어 먼저 확인받습니다. 서버 env 값(`/etc/morning-brief/app.env`)이라 바꾼 뒤 서비스를 다시 시작해야 합니다.
- `main` 머지. 곧 배포입니다. CI가 초록이어도 사용자가 하라고 할 때만 합니다.

## 개발 규칙

- **화면에 이모지를 쓰지 않는다**: 아이콘은 `apps/web/src/assets/icons/`에 24×24 SVG(선 1.6, 각진 끝)로 그리고 `Icon`으로 씁니다. 색은 글자색을 따릅니다.
  디자인은 "은행 창구 단말 + 통장" 콘셉트입니다(초록 기운 회색 바탕, 만원권 초록 강조, 제호만 Black Han Sans, 숫자 고정폭).
  흔한 AI 기본 디자인(그라데이션 배경, 왼쪽 굵은 테두리 카드 등)을 피합니다.
  그래프·표처럼 따로 떨어진 것만 흰 패널에 올리고, 줄글은 바탕에 바로 둡니다. 색은 `styles.css` 맨 위 토큰만 쓰고,
  라이트·다크 값을 함께 고칩니다(다크 값은 두 블록에 똑같이). 상승·하락 색을 바꾸면 색약 대비를 다시 확인합니다.
- **숫자는 AI가 만들지 않는다**: 시세 표는 코드가 직접 그립니다(`QuoteBoard.tsx`, `markdown.quote_line`). GPT에게는 제공한 숫자만 쓰도록 지시합니다.
- **날짜도 AI가 만들지 않는다**: FOMC·금통위는 공식 일정표, 실적 발표일은 Yahoo Finance 예정일을 씁니다. GPT 는 긴급 이슈를 고르기만 합니다.
- **링크도 AI가 만들지 않는다**: GPT는 기사 번호(`article_id`)만 고르고, 코드가 실제 링크를 붙입니다(`summarize.attach_links`).
  일정의 생중계·IR 주소도 `events.py` 에 적은 공식 주소만 씁니다. 주소를 바꾸면 브라우저로 열어 보고 확인한 날을 주석에 적습니다.
- **공부 글도 AI 글이라고 밝힌다**: 필기 개념·퀴즈·꼬리 질문은 GPT 가 쓰므로 공부 탭 머리에 "교재로 한 번 더 확인" 안내를 둡니다.
  교과서 원리만 쓰고 숫자는 [시세 데이터] 것만 쓰게 지시하고, 퀴즈 정답 번호가 보기 밖이면 코드가 버립니다(`summarize.clean_quiz`).
- **시각을 아는 일정만 초를 센다**: 남은 시간은 공식 발표 시각(FOMC)이나 회사가 알린 컨퍼런스콜 시각(Yahoo)이 있을 때만 흘려 보여 줍니다.
  실적 예정일의 Yahoo 시각은 "장 마감 뒤" 같은 자리 표시 값이라 쓰지 않습니다.
- **일부가 실패해도 브리핑은 나온다**: 시세·뉴스 출처 하나가 실패하면 건너뜁니다. GPT가 실패하면 `status: "fallback"`으로 시세와 헤드라인만 저장합니다.
- **Python은 uv가 따로 설치한다**: Mac 기본 Python(3.9)과 상관없습니다. `pip`·`python3`로 직접 설치하지 말고 `pnpm` 스크립트나 `uv`를 씁니다.
- 시각은 한국 시간(KST)입니다. 예약(`*_CRON`)의 요일은 `mon-fri`처럼 영문으로 씁니다(숫자는 거부됩니다).
- 시세 등락 색은 한국 관례대로 상승 빨강, 하락 파랑입니다. 나스닥 100 히트맵만 미국식(상승 초록, 하락 빨강)입니다(사용자 요청).
- **모바일이 먼저다**: 대부분 아이폰으로 봅니다. 기본 CSS 가 모바일이고, 넓은 화면은 `styles.css` 맨 아래 `@media`에서 덧붙입니다.
  화면 폭 구간은 모바일 ~599 · 태블릿 600–1023 · PC 1024–1439 · 넓은 PC 1440~ 입니다. 누르는 곳은 44px 이상으로 둡니다.
- **눌러도 화면이 들썩이지 않게 한다**: 고른 상태는 색·바탕·그림자·밑줄로만 표시하고 굵기·여백을 바꾸지 않습니다.
  데이터를 받기 전에도 자리 높이를 잡아 두고, 탭을 바꿔도 아래 내용이 밀리지 않게 합니다.
- **불러오는 중은 뼈대 화면, 실패는 다시 시도**: "불러오는 중…" 글자 대신 `Skeleton.tsx` 의 뼈대를 실제 화면과 같은 틀로 그립니다.
  요청은 15초(`REQUEST_TIMEOUT_MS`)가 지나면 응답 지연으로 끊고, 화면 전체가 실패하면 `ErrorMessage`(그림 + 다시 시도),
  그래프처럼 한 칸만 실패하면 `InlineError` 를 씁니다. `useApi` 의 `reload` 로 다시 부르고, 인터넷이 다시 연결되면 저절로 다시 부릅니다.
- **실시간 값은 카드·표에만**: 장중 실시간은 오늘 시세 카드와 전체 시세 표 숫자만 바꿉니다. AI 글·분야 카드·그래프는 아침 값 그대로 두고
  카드 아래 한 줄(`LiveNote`)로 지금 값이 실시간인지 아침 수집값인지 늘 알립니다. 지난 브리핑 화면에는 실시간을 붙이지 않습니다.
- **나란히 놓인 칸은 아래 끝을 맞춘다**: PC 에서 두 단이 나란하면 짧은 쪽 칸이 늘어나 아래 끝이 같게 하고, 늘어난 칸은 출처 줄을 맨 아래에 붙인다.
  한쪽이 너무 길면 늘이기보다 긴 쪽을 줄인다(예: 시장 탭 전체 시세 표는 PC 에서 줄 간격을 좁힘). 긴 목록은 옆 칸 높이에 맞추고 안에서 스크롤한다.
- **실시간이라고 부를 때만 실시간**: 장중 값은 받은 지 15분 안일 때만 "장중 실시간", 그보다 오래된 값은 "장 마감 · 마지막 거래 시각"으로 적는다.
- **움직임은 들어올 때 한 번**: 그래프 선 그리기·게이지 바늘처럼 화면에 들어올 때 한 번만 움직이고(`useInView`), `transform`·`opacity`·선 그리기만 써서 자리를 밀지 않는다.
  아이폰 "동작 줄이기"(`prefers-reduced-motion`)를 켜면 바로 끝 모습을 보여 준다. 새 움직임 클래스는 `styles.css` 맨 위 줄이기 블록에도 넣는다.
- **같은 종류의 카드는 같은 모양**: 사진이 없는 뉴스도 같은 자리에 분류 그림을 두고, 분야 카드는 시세 두 줄로 맞춥니다.

### 주석

**코드를 쓰면 주석을 꼭 남깁니다.** 다음에 영웅이나 다른 에이전트가 읽고 바로 고칠 수 있어야 합니다.

- 한국어로, 무엇을 왜 하는지 한두 줄 개조식으로 씁니다. 코드를 그대로 읽어 주는 주석은 쓰지 않습니다.
- 파일 맨 위에 이 파일이 맡는 일을 한두 줄로 적습니다 (Python은 모듈 docstring, TS는 `//` 줄).
- 공개 함수·React 컴포넌트 위에는 한 줄 설명을 답니다 (Python `"""…"""`, TS `/** … */`).
- 숫자·정규식·임계값·순서처럼 "왜 이 값인지" 코드만 봐서는 모르는 곳에는 이유를 적습니다 (예: `FRESH_HOURS = 3  # 감시 주기 1시간 + 피드 지연`).
- CSS는 섹션 머리에 무엇을 어떻게 배치하는지, 토큰은 어디에 쓰는 색인지 적습니다.
- 테스트 이름과 설명도 한국어로 씁니다. 로그 메시지도 기존 코드처럼 한국어로 짧게 씁니다.
- 변수·함수 이름, 라이브러리·API 이름은 영어 그대로 둡니다.

## 실행과 검사

처음 한 번: [uv](https://docs.astral.sh/uv/getting-started/installation/), Node 22, pnpm을 설치하고 `pnpm install`, `cp .env.example .env` 후 값을 채웁니다.

```bash
pnpm dev:api              # API     http://localhost:8000  (API 문서: /api/docs)
pnpm dev:web              # 앱 화면  http://localhost:5173
pnpm brief:run --no-push  # 브리핑 한 번 만들기 (GPT 요금, .env 의 DB 에 저장)
pnpm check                # 커밋 전에 반드시. CI와 같은 검사(포맷·린트·테스트·빌드)
pnpm format               # 포맷을 자동으로 맞춤
```

- `brief:run`은 GPT 요금이 들고 `.env`의 DB에 실제로 저장합니다. 로컬은 `MONGODB_DB=morning_brief_dev`로 서버 데이터와 나눕니다.
- 아이폰 알림은 HTTPS 서버에서만 동작합니다. 로컬에서는 화면만 확인합니다.

### 화면 확인

화면을 바꾸면 `pnpm dev:api`와 `pnpm dev:web`을 띄우고 아래를 확인합니다.

1. 아이폰 폭(390px)부터 보고, 태블릿(834)·PC(1280)·넓은 PC(1680)도 봅니다. 아주 좁은 폰(360)도 한 번 봅니다.
2. 어느 폭에서도 화면이 가로로 밀리지 않고, 숫자·글자가 잘리지 않아야 합니다.
3. 탭·지표·근거 보기처럼 누르는 것을 눌러 보고, 아래 내용이 움직이지 않는지 봅니다.
4. 라이트·다크를 모두 봅니다.

## 비밀 정보

- API 키·토큰(`OPENAI_API_KEY`, `MONGODB_URI`의 비밀번호, `VAPID_PRIVATE_KEY`, `NOTION_TOKEN`, `S3_SECRET_KEY`, GitHub 토큰 등)은 절대 코드, 커밋, 문서, Notion에 적지 않습니다.
- 로컬은 루트 `.env`(커밋되지 않음), 서버는 컨테이너의 `/etc/morning-brief/app.env`에만 둡니다.
- 에이전트는 사용자가 요청하면 로컬 `.env`를 만들거나 고칠 수 있습니다. 값을 대화·로그에 다시 출력하지 않고, 필요 없으면 열어 보지 않습니다.
  서버 env(`/etc/morning-brief/app.env`)는 여전히 가원이 맡습니다.

## Git

- **`main`에 머지되면 홈서버에 배포됩니다.** 작업은 브랜치에서 하고, PR의 CI가 초록일 때 `main`에 합칩니다. `main`에 바로 푸시하지 않습니다.
- 커밋과 푸시는 사용자가 요청했을 때만 합니다. 큰 작업은 논리 단위로 나눠 조금씩 커밋합니다.
- 커밋 메시지는 제목 한 줄 + 불릿입니다. 마지막 불릿은 검증입니다. `Co-Authored-By` 같은 도구 표시는 붙이지 않습니다.

```
<type>(<scope>): <한국어 개조식 제목 — …함/…음>

- 무엇을 바꿨는지 한 줄
- 검증: pnpm check 통과, 화면 확인
```

  `<type>`은 `feat` `fix` `refactor` `docs` `chore` `test` `ci`, `<scope>`는 `api` `web` `infra`처럼 바꾼 곳입니다.
- 작성자 정보(git user)는 각자 설정한 대로 두고 바꾸지 않습니다.

## 하네스: 에이전트 규칙이 들어 있는 파일

| 파일 | 하는 일 |
|---|---|
| `AGENTS.md` | 모든 에이전트가 따르는 규칙 (이 파일) |
| `CLAUDE.md` | Claude Code 진입 파일. 이 파일을 불러오고 Claude Code 전용 내용만 덧붙임 |
| `.claude/settings.json` | Claude Code 권한. 검사 명령은 바로 허용, 요금·DB 쓰기·배포·라이브러리 추가·서버 설정 수정은 물어보고, 강제 푸시·`main` 직접 푸시는 막음. 저장소에 커밋되어 같이 쓰는 사람 모두에게 적용 |
| `.github/pull_request_template.md` | PR 본문 순서와 확인 목록 |
| `PLAN.md` · `README.md` | 기획과 사용법. 기능이 바뀌면 같이 고칩니다 |
| `infra/home-server/README.md` | 서버 구성과 운영. 서버를 바꾸면 같이 고칩니다 |

개인 설정은 `.claude/settings.local.json`(커밋 안 됨)에 둡니다.
