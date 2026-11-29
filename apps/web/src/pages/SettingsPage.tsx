// 설정 화면(위쪽 막대의 설정 버튼): 화면 테마와 아침 알림 켜기·끄기·시험 발송.
// 아이폰은 홈 화면에 추가한 앱에서만 알림을 켤 수 있어서, 그 전에는 설치 안내를 먼저 보여 준다.
import { useEffect, useState } from "react";

import { Icon } from "../components/Icon";
import { InstallGuide } from "../components/InstallGuide";
import {
  currentSubscription,
  disablePush,
  enablePush,
  pushSupport,
  sendTestPush,
} from "../lib/push";
import { setTheme, THEME_LABEL, useTheme, type Theme } from "../lib/theme";

const THEMES: Theme[] = ["system", "light", "dark"];

/** 화면 테마 고르기. 헤더의 테마 버튼과 같은 값을 쓴다 */
function ThemeSetting() {
  const theme = useTheme();
  return (
    <section className="setting">
      <h2 className="kicker">
        <Icon name="system" />
        화면 테마
      </h2>
      <div className="segmented" role="radiogroup" aria-label="화면 테마">
        {THEMES.map((value) => (
          <button
            key={value}
            type="button"
            role="radio"
            aria-checked={theme === value}
            onClick={() => setTheme(value)}
          >
            {THEME_LABEL[value]}
          </button>
        ))}
      </div>
      <p className="muted">기기 설정을 고르면 아이폰의 라이트·다크 모드를 따라가요.</p>
    </section>
  );
}

// 서버 push.send 결과(sent·gone·failed)별 안내 문구
const TEST_RESULT: Record<string, string> = {
  sent: "시험 알림을 보냈어요. 몇 초 안에 도착해요.",
  gone: "이 기기의 알림 등록이 끊겼어요. 알림을 다시 켜 주세요.",
  failed: "알림을 보내지 못했어요. 잠시 후 다시 시도해 주세요.",
};

/** 설정 화면. 알림 버튼은 처리하는 동안 막아 두고(busy), 결과는 아래 한 줄로 알린다 */
export function SettingsPage() {
  const support = pushSupport();
  const [subscription, setSubscription] = useState<PushSubscription | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    currentSubscription().then(setSubscription, () => setSubscription(null));
  }, []);

  async function run(action: () => Promise<void>) {
    setBusy(true);
    setMessage(null);
    try {
      await action();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "문제가 생겼어요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <header className="page-title">
        <h1>설정</h1>
      </header>

      {support === "needs-install" && <InstallGuide open />}

      <ThemeSetting />

      <section className="setting">
        <h2 className="kicker">
          <Icon name="bell" />
          아침 알림
        </h2>
        {support === "needs-install" && (
          <p className="muted">
            홈 화면에 추가한 앱에서 알림을 켤 수 있어요. 위 안내를 따라 주세요.
          </p>
        )}
        {support === "unsupported" && (
          <p className="muted">
            이 브라우저는 알림을 지원하지 않아요. 아이폰은 Safari 에서 열어 주세요.
          </p>
        )}
        {support === "supported" && (
          <>
            <p className="muted">평일 아침 브리핑이 만들어지면 알림으로 알려 드려요.</p>
            {subscription ? (
              <div className="actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => setMessage(TEST_RESULT[await sendTestPush(subscription)]))
                  }
                >
                  시험 알림 보내기
                </button>
                <button
                  type="button"
                  className="secondary"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      await disablePush(subscription);
                      setSubscription(null);
                      setMessage("알림을 껐어요.");
                    })
                  }
                >
                  알림 끄기
                </button>
              </div>
            ) : (
              <div className="actions">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      setSubscription(await enablePush());
                      setMessage("알림을 켰어요. 시험 알림으로 확인해 보세요.");
                    })
                  }
                >
                  알림 켜기
                </button>
              </div>
            )}
          </>
        )}
        {message && <p className="message">{message}</p>}
      </section>
    </>
  );
}
