import { configureStore, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector } from "react-redux";
import { api } from "./api";

/** The windows that can be opened from anywhere. */
export type Window = "find" | "practice" | "person" | "visit";
const ui = createSlice({
  name: "ui",
  initialState: { open: null as Window | null, personId: null as string | null, at: null as { day: string; minute: number } | null, live: false },
  reducers: {
    show: (s, a: PayloadAction<Window | { window: Window; personId?: string; at?: { day: string; minute: number } } | null>) => {
      const at = typeof a.payload === "string" || !a.payload ? { window: a.payload } : a.payload;
      s.open = at.window;
      s.personId = ("personId" in at && at.personId) || null;
      s.at = ("at" in at && at.at) || null;
    },
    /** Whether news comes in right now. */
    heard: (s, a: PayloadAction<boolean>) => void (s.live = a.payload),
  },
});
export const { show, heard } = ui.actions;

export function makeStore() {
  const store = configureStore({ reducer: { [api.reducerPath]: api.reducer, ui: ui.reducer }, middleware: (d) => d().concat(api.middleware) });
  setupListeners(store.dispatch); // loads again when the network comes back
  return store;
}
export type Store = ReturnType<typeof makeStore>;
export type State = ReturnType<Store["getState"]>;
export const useStoreDispatch = useDispatch.withTypes<Store["dispatch"]>();
export const useStoreState = useSelector.withTypes<State>();
