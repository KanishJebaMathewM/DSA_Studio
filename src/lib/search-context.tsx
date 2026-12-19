import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { useRouterState } from "@tanstack/react-router";

interface SearchCtx {
  query: string;
  setQuery: (q: string) => void;
}

const Ctx = createContext<SearchCtx>({ query: "", setQuery: () => {} });

export function SearchProvider({ children }: { children: ReactNode }) {
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  const [filter, setFilter] = useState({ pathname: "", query: "" });
  const query = filter.pathname === pathname ? filter.query : "";
  const setQuery = useCallback((query: string) => setFilter({ pathname, query }), [pathname]);
  return <Ctx.Provider value={{ query, setQuery }}>{children}</Ctx.Provider>;
}

export function useGlobalSearch() {
  return useContext(Ctx);
}
