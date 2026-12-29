import { configureStore, createListenerMiddleware, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector } from "react-redux";
import { api } from "./api";

/** What belongs to this screen and not to the server. */
const ui = createSlice({
  name: "ui",
  initialState: { ask: false, question: "", finder: false },
  reducers: {
    /** Opens the Ask panel. With a question it is asked right away. */
    showAsk: (s, a: PayloadAction<boolean | string>) => {
      s.ask = a.payload !== false;
      s.question = typeof a.payload === "string" ? a.payload : "";
    },
    asked: (s) => void (s.question = ""),
    showFinder: (s, a: PayloadAction<boolean>) => void (s.finder = a.payload),
  },
});
export const { showAsk, asked, showFinder } = ui.actions;

/*
 * The services send their lines for the log a second after the change itself, so a history that
 * loads at once would miss the newest line. It loads once more a little later.
 */
function lateLog() {
  const later = createListenerMiddleware();
  later.startListening({
    predicate: (action) => action.type === `${api.reducerPath}/executeMutation/fulfilled`,
    effect: async (_, { cancelActiveListeners, delay, dispatch }) => {
      cancelActiveListeners();
      await delay(2000);
      dispatch(api.util.invalidateTags(["Log"]));
    },
  });
  return later.middleware;
}

export function makeStore() {
  const store = configureStore({ reducer: { [api.reducerPath]: api.reducer, ui: ui.reducer }, middleware: (d) => d().prepend(lateLog()).concat(api.middleware) });
  // Loads again when the tab gets the focus or the network comes back.
  setupListeners(store.dispatch);
  return store;
}
export type Store = ReturnType<typeof makeStore>;
export type State = ReturnType<Store["getState"]>;
export const useStoreDispatch = useDispatch.withTypes<Store["dispatch"]>();
export const useStoreState = useSelector.withTypes<State>();
