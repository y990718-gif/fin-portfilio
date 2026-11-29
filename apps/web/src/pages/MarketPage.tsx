// 시장 탭: 수집한 숫자만 보여 준다. 고른 지표는 주소(?t=)에 남겨 새로고침·공유해도 그대로다.
import { useSearchParams } from "react-router";

import { Kicker } from "../components/BriefingView";
import { Heatmap } from "../components/Heatmap";
import { IssueBanner } from "../components/IssueBanner";
import { LiveNote, QuoteTable, QuoteTabs } from "../components/QuoteBoard";
import { QuoteChart } from "../components/QuoteChart";
import { SentimentPanel } from "../components/SentimentPanel";
import { MarketSkeleton } from "../components/Skeleton";
import { ErrorMessage } from "../components/Status";
import { api, useApi } from "../lib/api";
import { editionDate } from "../lib/format";
import { useLiveQuotes, withLive } from "../lib/live";
import { defaultTicker } from "../lib/market";

/** 시장 탭: 수집한 숫자만. 묶음 탭·흐름 그래프·시장 심리·전체 시세·나스닥 100 히트맵 */
export function MarketPage() {
  const state = useApi(api.latestBriefing, "latest");
  const [params, setParams] = useSearchParams();
  // 장중이면 카드·표 숫자를 실시간 값으로 덮는다. 그래프는 종가 기록이라 아침 값 그대로
  const live = useLiveQuotes();

  if (state.status === "loading") return <MarketSkeleton />;
  if (state.status === "error") {
    return (
      <ErrorMessage
        error={state.error}
        emptyText="아직 수집한 시세가 없어요."
        onRetry={state.reload}
      />
    );
  }
  const quotes = state.data.quotes;
  const shown = withLive(quotes, live.quotes, state.data.created_at);
  const wanted = params.get("t");
  const quote =
    quotes.find((q) => q.ticker === wanted) ??
    quotes.find((q) => q.ticker === defaultTicker(quotes));
  // 고른 지표는 주소(?t=)에 남겨 공유·뒤로 가기가 되게 하되, 방문 기록은 쌓지 않는다
  const select = (ticker: string) =>
    setParams({ t: ticker }, { replace: true, preventScrollReset: true });

  return (
    <>
      <header className="page-title">
        <h1>시장</h1>
        <p>
          {editionDate(state.data.date)} 브리핑 기준 · 장중에는 카드·표가 실시간으로 바뀌어요 · AI
          가 만든 숫자가 아니에요
        </p>
      </header>
      <IssueBanner />
      <QuoteTabs quotes={shown} selected={quote?.ticker ?? null} onSelect={select} />
      <LiveNote quotes={shown} live={live} />
      <div className="market-grid">
        <section className="panel chart-panel">
          <Kicker icon="stocks" note="그래프를 누르면 날짜별 값">
            흐름
          </Kicker>
          {quote ? (
            <QuoteChart key={quote.ticker} quote={quote} />
          ) : (
            <p className="muted">시세가 없어요.</p>
          )}
        </section>
        <SentimentPanel />
        <section className="panel table-panel">
          <Kicker icon="quotes" note="종목을 누르면 그래프가 바뀌어요">
            전체 시세
          </Kicker>
          <QuoteTable quotes={shown} selected={quote?.ticker ?? null} onSelect={select} />
          <p className="caption">Yahoo Finance · 은행 고시 환율과 조금 다를 수 있어요</p>
        </section>
      </div>
      <Heatmap />
    </>
  );
}
