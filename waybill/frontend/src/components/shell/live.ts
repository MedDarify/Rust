"use client";

import { useEffect } from "react";
import type { News } from "@/lib/types";
import { heard, setLive, useStoreDispatch } from "@/store";
import { api, EVERYTHING, type Tag, tagsOf } from "@/store/api";

const PAUSE = 1200;

/**
 * Keeps one connection to the server open. Every event says which lists are old; they are
 * loaded again together, at most once in PAUSE, however many events come in.
 */
export function useLive() {
  const dispatch = useStoreDispatch();
  useEffect(() => {
    const source = new EventSource("/api/live");
    const old = new Set<Tag>();
    let timer: ReturnType<typeof setTimeout> | undefined;
    let lost = false;
    const reload = (tags: Tag[]) => {
      tags.forEach((t) => old.add(t));
      timer ??= setTimeout(() => {
        timer = undefined;
        dispatch(api.util.invalidateTags([...old]));
        old.clear();
      }, PAUSE);
    };
    source.onopen = () => {
      dispatch(setLive(true));
      if (lost) reload(EVERYTHING); // something may have happened while we were away
      lost = false;
    };
    source.onerror = () => {
      lost = true;
      dispatch(setLive(false));
    };
    source.onmessage = (e: MessageEvent<string>) => {
      const news = JSON.parse(e.data) as News;
      reload(tagsOf(news.name));
      dispatch(heard(news));
    };
    return () => {
      clearTimeout(timer);
      source.close();
      dispatch(setLive(false));
    };
  }, [dispatch]);
}
