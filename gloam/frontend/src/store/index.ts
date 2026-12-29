import { configureStore, createSlice, type PayloadAction } from "@reduxjs/toolkit";
import { setupListeners } from "@reduxjs/toolkit/query";
import { useDispatch, useSelector } from "react-redux";
import type { Block, Step } from "@/gen/views";
import { api } from "./api";

/** An answer that is being written. It lives here and not in a page, so it goes on while the person looks elsewhere. */
export type Live = { question: string; steps: Step[]; blocks: Block[]; text: string; began: number };
/** The key of a chat that has no id yet. */
export const NEW = "new";

const ui = createSlice({
  name: "ui",
  initialState: { finder: false, live: {} as Record<string, Live> },
  reducers: {
    showFinder: (s, a: PayloadAction<boolean>) => void (s.finder = a.payload),
    begin: (s, a: PayloadAction<{ key: string; question: string; began: number }>) => void (s.live[a.payload.key] = { question: a.payload.question, steps: [], blocks: [], text: "", began: a.payload.began }),
    /** The server gave the new chat its id. */
    named: (s, a: PayloadAction<string>) => {
      if (!s.live[NEW]) return;
      s.live[a.payload] = s.live[NEW];
      delete s.live[NEW];
    },
    grew: (s, a: PayloadAction<{ key: string; text?: string; step?: Step; block?: Block }>) => {
      const live = s.live[a.payload.key];
      if (!live) return;
      if (a.payload.text) live.text += a.payload.text;
      if (a.payload.step) live.steps.push(a.payload.step);
      if (a.payload.block) live.blocks.push(a.payload.block);
    },
    over: (s, a: PayloadAction<string>) => void delete s.live[a.payload],
  },
});
export const { showFinder, begin, named, grew, over } = ui.actions;

export function makeStore() {
  const store = configureStore({ reducer: { [api.reducerPath]: api.reducer, ui: ui.reducer }, middleware: (d) => d().concat(api.middleware) });
  setupListeners(store.dispatch); // loads again when the network comes back
  return store;
}
export type Store = ReturnType<typeof makeStore>;
export type State = ReturnType<Store["getState"]>;
export const useStoreDispatch = useDispatch.withTypes<Store["dispatch"]>();
export const useStoreState = useSelector.withTypes<State>();
