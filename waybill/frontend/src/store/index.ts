import { configureStore, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector } from "react-redux";
import type { News } from "@/lib/types";
import { api } from "./api";

/** What belongs to this screen and not to the server. */
const ui = createSlice({
  name: "ui",
  initialState: { finder: false, drawer: "" as "" | "asks" | "news", live: false, news: [] as News[], fresh: 0 },
  reducers: {
    showFinder: (s, a: PayloadAction<boolean>) => void (s.finder = a.payload),
    showDrawer: (s, a: PayloadAction<"" | "asks" | "news">) => {
      s.drawer = a.payload;
      if (a.payload === "news") s.fresh = 0;
    },
    setLive: (s, a: PayloadAction<boolean>) => void (s.live = a.payload),
    /** Keeps the last things that happened while this page was open. */
    heard: (s, a: PayloadAction<News>) => {
      if (!a.payload.text) return;
      s.news = [a.payload, ...s.news].slice(0, 40);
      if (s.drawer !== "news") s.fresh += 1;
    },
  },
});
export const { showFinder, showDrawer, setLive, heard } = ui.actions;

export function makeStore() {
  const store = configureStore({ reducer: { [api.reducerPath]: api.reducer, ui: ui.reducer }, middleware: (d) => d().concat(api.middleware) });
  setupListeners(store.dispatch); // loads again when the network comes back
  return store;
}
export type Store = ReturnType<typeof makeStore>;
export type State = ReturnType<Store["getState"]>;
export const useStoreDispatch = useDispatch.withTypes<Store["dispatch"]>();
export const useStoreState = useSelector.withTypes<State>();
