import { connect, type Misty } from "@misty/sdk";
import { NoticeViewport, PaneLoading, TextCaret, TooltipProvider } from "@misty/ui";
import { StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import App, { OPEN_TABLE } from "./App";
import "./app.css";
import { registerTools } from "./misty/tools";
import { MistyContext, type MistyContextValue } from "./tables/hooks";
import { personPlayer } from "./tables/store";

function follow(mode: "light" | "dark") {
  document.documentElement.dataset.theme = mode;
}

function Root() {
  const [context, setContext] = useState<MistyContextValue | null>(null);
  const [error, setError] = useState<Error | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let live = true;
    let misty: Misty | null = null;
    let offTheme = () => {};
    connect()
      .then((client) => {
        if (!live) return;
        misty = client;
        follow(client.theme().mode);
        offTheme = client.onTheme((theme) => follow(theme.mode));
        setContext({ misty: client, me: personPlayer(client) });
        void registerTools(client, (tableId) => window.dispatchEvent(new CustomEvent(OPEN_TABLE, { detail: tableId })));
      })
      .catch((reason: unknown) => {
        if (live) setError(reason instanceof Error ? reason : new Error("BoredGamz couldn't reach Misty."));
      });
    return () => {
      live = false;
      offTheme();
      void misty;
    };
  }, [attempt]);

  if (!context) {
    return (
      <div className="h-dvh">
        <PaneLoading label="Opening BoredGamz" what="BoredGamz" error={error} onRetry={() => { setError(null); setAttempt((n) => n + 1); }} />
      </div>
    );
  }
  return (
    <MistyContext.Provider value={context}>
      <App />
    </MistyContext.Provider>
  );
}

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <TooltipProvider>
      <Root />
      <TextCaret />
      <NoticeViewport />
    </TooltipProvider>
  </StrictMode>,
);
