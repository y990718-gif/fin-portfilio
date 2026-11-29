// 아이폰 홈 화면 추가 안내. 홈 화면 앱으로 열어야 알림을 켤 수 있어서 AI 브리핑·설정 화면에 띄운다.
import { Icon } from "./Icon";

/**
 * 아이폰 Safari 에서 홈 화면에 추가하는 방법. 추가해야 아침 알림을 받을 수 있다.
 * 브리핑 화면에서는 한 줄로 접어 두어 본문을 가리지 않고, 설정 화면에서는 펼쳐 둔다.
 */
export function InstallGuide({ open = false }: { open?: boolean }) {
  return (
    <details className="notice install-guide" open={open}>
      <summary>
        <Icon name="install" />
        <span>
          <b>홈 화면에 추가하면 아침 알림을 받을 수 있어요</b>
          <span className="install-more">방법 보기</span>
        </span>
      </summary>
      <ol className="steps">
        <li>
          Safari 아래쪽의 <strong>공유 버튼</strong>(네모에서 화살표가 나온 모양)을 눌러요.
        </li>
        <li>
          <strong>홈 화면에 추가</strong>를 눌러요.
        </li>
        <li>홈 화면에 생긴 아이콘으로 앱을 열고, 오른쪽 위 설정 버튼에서 알림을 켜요.</li>
      </ol>
    </details>
  );
}
