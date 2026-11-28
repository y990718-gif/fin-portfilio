import { useState } from "react";
import { Link, useParams } from "react-router";

import { BriefingView, Kicker } from "../components/BriefingView";
import { Icon } from "../components/Icon";
import { MarketBoard, MarketStrip } from "../components/QuoteBoard";
import { ErrorMessage, Loading } from "../components/Status";
import { api, useApi, type Briefing } from "../lib/api";
import { defaultTicker } from "../lib/market";

/** 지난 브리핑 한 장 아래에 그날 쓴 시세를 함께 보여 준다 */
function DayMarket({ briefing }: { briefing: Briefing }) {
  const [picked, setPicked] = useState<string | null>(null);
  if (briefing.quotes.length === 0) return null;
  const ticker = picked ?? defaultTicker(briefing.quotes);
  return (
    <section className="day-market">
      <Kicker icon="quotes" note="마지막 거래일 기준">
        이날의 시세
      </Kicker>
      <MarketStrip quotes={briefing.quotes} selected={ticker} onSelect={setPicked} />
      <div className="panel">
        <MarketBoard quotes={briefing.quotes} selected={ticker} onSelect={setPicked} />
      </div>
    </section>
  );
}

export function BriefingPage() {
  const { date = "" } = useParams();
  const state = useApi(() => api.briefing(date), date);
  return (
    <>
      <Link to="/briefings" className="back">
        <Icon name="back" />
        지난 브리핑
      </Link>
      {state.status === "loading" && <Loading />}
      {state.status === "error" && (
        <ErrorMessage error={state.error} emptyText="이 날짜의 브리핑은 없어요." />
      )}
      {state.status === "ready" && (
        <>
          <BriefingView briefing={state.data} />
          <DayMarket briefing={state.data} />
        </>
      )}
    </>
  );
}
