import { configureStore, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector } from "react-redux";
import { api } from "./api";

/** What belongs to this screen and not to the server. */
const ui = createSlice({
  name: "ui",
  initialState: { finder: false },
  reducers: { showFinder: (s, a: PayloadAction<boolean>) => void (s.finder = a.payload) },
});
export const { showFinder } = ui.actions;

export function makeStore() {
  const store = configureStore({ reducer: { [api.reducerPath]: api.reducer, ui: ui.reducer }, middleware: (d) => d().concat(api.middleware) });
  // Loads again when the network comes back.
  setupListeners(store.dispatch);
  return store;
}
export type Store = ReturnType<typeof makeStore>;
export type State = ReturnType<Store["getState"]>;
export const useStoreDispatch = useDispatch.withTypes<Store["dispatch"]>();
export const useStoreState = useSelector.withTypes<State>();
