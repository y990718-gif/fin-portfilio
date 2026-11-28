# CLAUDE.md

프로젝트 규칙은 모두 AGENTS.md에 있습니다. 다른 에이전트와 같은 규칙을 쓰기 위해 그대로 가져옵니다.
규칙을 고칠 때는 AGENTS.md를 고칩니다.

@AGENTS.md

## Claude Code 전용

- Notion 작업일지는 연결된 Notion 커넥터로 씁니다. 데이터 소스 `collection://38d7ac18-71de-41df-816f-0defa99512b3`에 `notion-create-pages`로 페이지를 만들고, 같은 날 이어서 작업했다면 그날 페이지를 찾아서 내용을 덧붙입니다.
  커넥터가 이 데이터 소스를 열지 못하면(가원 계정으로 연결된 경우 404) 붙여넣기용 작업일지를 대화에 남깁니다.
- 작업일지는 커밋·푸시가 끝난 뒤에 써서 커밋 해시를 넣습니다.
- 화면 시안과 아이콘은 Claude Design으로 먼저 뽑습니다: Artifact `quickstart`(intent `design`) → Design 타입 캔버스에
  모바일(390)·태블릿(834)·PC(1280)·넓은 PC(1680) 시안과 에셋 시트를 그리고, 확정한 SVG를 `apps/web/src/assets/icons/`로 옮깁니다.
  캔버스는 만든 사람만 볼 수 있으니, 다른 사람에게 보여 주려면 페이지의 Share 메뉴에서 공유해야 한다고 알려 줍니다.
- 사용자가 직접 해야 하는 일(키 발급, Atlas·GitHub 로그인, 서버 env 값)은 대신 하지 않고 단계별로 안내합니다.
- 하네스(권한)는 `.claude/settings.json`에 있고 **저장소에 커밋됩니다.** 고치면 같이 쓰는 사람 모두에게 갑니다. 개인 설정은 `.claude/settings.local.json`(커밋 안 됨)에 둡니다.
- `.claude/settings.json`이 하는 일
  - 바로 허용: `pnpm check`·포맷·린트·빌드·테스트, `pnpm dev:*`, PR·CI 상태 보기
  - 물어보고 실행: `pnpm brief:run`(GPT 요금·DB 저장), `morning-brief` 명령, `gh pr merge`(= 배포), 수동 배포 실행, 라이브러리 추가,
    `infra/`·`.github/`·`.claude/settings.json` 수정
  - 막음: `.env` 읽기·쓰기, 강제 푸시, `main`으로 바로 푸시, 검사를 건너뛰는 관리자 머지
  - 커밋·PR에 Claude 표시가 붙지 않게 attribution을 껐습니다.
