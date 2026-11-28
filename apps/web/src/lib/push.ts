// 아침 알림(웹 푸시). 아이폰은 Safari 에서 "홈 화면에 추가"한 앱으로 열었을 때만 알림을 받을 수 있다.
import { request } from "./api";

export type PushSupport =
  | "supported"
  | "needs-install" // 아이폰 Safari 에서 아직 홈 화면에 추가하지 않음
  | "unsupported";

/** 홈 화면에 추가한 앱으로 열었는지. 아이폰 Safari 는 navigator.standalone 으로 알려 준다. */
export function isStandalone(): boolean {
  return (
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

/** 아이폰·아이패드인지 (userAgent 로 판단). */
export function isIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent);
}

/** 이 기기에서 알림을 켤 수 있는지. 아이폰은 홈 화면 앱으로 열지 않았으면 needs-install. */
export function pushSupport(): PushSupport {
  const capable =
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (capable && (!isIos() || isStandalone())) return "supported";
  if (isIos() && !isStandalone()) return "needs-install";
  return "unsupported";
}

/** 알림을 받는 서비스 워커(/sw.js)를 등록한다. 실패해도 화면은 그대로 쓸 수 있다. */
export function registerServiceWorker(): void {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch((error) => {
      console.error("서비스 워커 등록 실패", error);
    });
  }
}

async function registration(): Promise<ServiceWorkerRegistration> {
  return navigator.serviceWorker.ready;
}

/** 이 기기에 이미 켜 둔 알림 구독. 알림을 못 쓰는 환경이면 null. */
export async function currentSubscription(): Promise<PushSubscription | null> {
  if (pushSupport() !== "supported") return null;
  return (await registration()).pushManager.getSubscription();
}

function base64UrlToBytes(value: string): Uint8Array<ArrayBuffer> {
  const padded = (value + "=".repeat((4 - (value.length % 4)) % 4))
    .replace(/-/g, "+")
    .replace(/_/g, "/");
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

/** 버튼을 눌렀을 때만 부른다. 아이폰은 사용자가 누른 순간에만 알림 권한을 물어볼 수 있다. */
export async function enablePush(): Promise<PushSubscription> {
  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("알림이 허용되지 않았어요. 설정 앱 → 알림에서 이 앱을 허용해 주세요.");
  }
  const { public_key } = await request<{ public_key: string }>("/api/push/public-key");
  const reg = await registration();
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: base64UrlToBytes(public_key),
    }));
  await request("/api/push/subscriptions", {
    method: "POST",
    body: JSON.stringify(subscription.toJSON()),
  });
  return subscription;
}

/** 서버에서 이 기기 등록을 지운 뒤 브라우저 구독도 끊는다. */
export async function disablePush(subscription: PushSubscription): Promise<void> {
  await request("/api/push/unsubscribe", {
    method: "POST",
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  });
  await subscription.unsubscribe();
}

/** 이 기기에만 시험 알림을 보낸다. 결과: "sent" | "gone"(등록이 끊김) | "failed". */
export async function sendTestPush(subscription: PushSubscription): Promise<string> {
  const { result } = await request<{ result: string }>("/api/push/test", {
    method: "POST",
    body: JSON.stringify({ endpoint: subscription.endpoint }),
  });
  return result;
}
