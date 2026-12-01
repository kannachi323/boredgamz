import type { Route } from "@misty/sdk";
import { useEffect, useState } from "react";
import { useMisty } from "./tables/hooks";
import { Lobby } from "./ui/Lobby";
import { TableSheet } from "./ui/TableSheet";

export const OPEN_TABLE = "boredgamz:open-table";

export default function App() {
  const { misty } = useMisty();
  const [route, setRoute] = useState<Route>(() => misty.route());

  useEffect(() => misty.onRoute(setRoute), [misty]);

  const open = (tableId: string | null) => {
    const next: Route = tableId ? { path: "/table", params: { id: tableId } } : { path: "/", params: {} };
    setRoute((current) => (current.path === next.path && current.params.id === next.params.id ? current : next));
    void misty.navigate(next);
  };

  useEffect(() => {
    const follow = (event: Event) => open((event as CustomEvent<string | null>).detail);
    window.addEventListener(OPEN_TABLE, follow);
    return () => window.removeEventListener(OPEN_TABLE, follow);
  });

  const tableId = route.path === "/table" ? route.params.id : undefined;
  if (tableId) return <TableSheet key={tableId} tableId={tableId} onOpen={open} />;
  return <Lobby onOpen={open} />;
}
