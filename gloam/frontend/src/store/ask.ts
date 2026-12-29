"use client";

import { useRouter } from "next/navigation";
import { toast } from "sonner";
import type { MessageView, Piece } from "@/gen/views";
import { messageOf } from "@/lib/problem";
import { streamAnswer } from "@/lib/stream";
import { api } from "./api";
import { begin, grew, named, NEW, over, type Store, useStoreDispatch } from "./index";

export type Question = { text: string; fileIds?: string[]; model?: string; think?: boolean; library?: boolean; voice?: boolean; projectId?: string | null };
type Dispatch = Store["dispatch"];
/** Lets a person stop an answer from any page. */
const stops = new Map<string, AbortController>();
export const stopAnswer = (key: string) => stops.get(key)?.abort();

/** Asks and follows the answer to its end. Resolves with the finished message, or null when it failed or was stopped. */
async function follow(dispatch: Dispatch, chatId: string | null, path: string, q: Question, onStart?: (chatId: string) => void, onText?: (text: string) => void): Promise<MessageView | null> {
  let key = chatId ?? NEW;
  if (stops.has(key)) return null;
  const stop = new AbortController();
  stops.set(key, stop);
  let done: MessageView | null = null;
  dispatch(begin({ key, question: q.text, began: Date.now() }));
  const onPiece = (p: Piece) => {
    if (p.type === "start") {
      if (key === NEW) {
        stops.delete(NEW);
        key = p.chatId;
        stops.set(key, stop);
        dispatch(named(key));
      }
      // Everything after the question goes. That is nothing for a new question, and the old answer when asked again.
      dispatch(api.util.updateQueryData("chat", key, (d) => {
        const at = d.messages.findIndex((m) => m.id === p.question.id);
        if (at < 0) d.messages.push(p.question);
        else d.messages.length = at + 1;
      }));
      onStart?.(key);
    } else if (p.type === "text") {
      dispatch(grew({ key, text: p.text }));
      onText?.(p.text);
    } else if (p.type === "step") dispatch(grew({ key, step: p.step }));
    else if (p.type === "block") dispatch(grew({ key, block: p.block }));
    else if (p.type === "problem") toast.error(p.message);
    else if (p.type === "end") {
      done = p.message;
      dispatch(api.util.updateQueryData("chat", key, (d) => void (d.messages.some((m) => m.id === p.message.id) || d.messages.push(p.message))));
    }
  };
  try {
    await streamAnswer(path, q, stop.signal, onPiece);
  } catch (e) {
    if (!stop.signal.aborted) {
      dispatch(over(key));
      stops.delete(key);
      throw e;
    }
    // The server keeps what was written until now. It needs a moment to save it.
    await new Promise((r) => setTimeout(r, 350));
    if (key !== NEW) await dispatch(api.endpoints.chat.initiate(key, { forceRefetch: true, subscribe: false }));
  } finally {
    stops.delete(key);
    dispatch(over(key));
    dispatch(api.util.invalidateTags(["Chats", "Me", "Usage", "Memory", "Project"]));
  }
  return done;
}

export function useAsk() {
  const dispatch = useStoreDispatch();
  const router = useRouter();
  const say = (e: unknown) => {
    toast.error(messageOf(e));
    return null;
  };
  return {
    /** Starts a chat and opens its page as soon as it has an address. */
    start: (q: Question) => follow(dispatch, null, "/chats", q, (id) => router.push(`/app/chats/${id}`)).catch(say),
    ask: (chatId: string, q: Question) => follow(dispatch, chatId, `/chats/${chatId}/messages`, q).catch(say),
    again: (chatId: string, q: Omit<Question, "text">, question: string) => follow(dispatch, chatId, `/chats/${chatId}/again`, { ...q, text: question }).catch(say),
    /** For the voice page: it stays where it is, and hears every word. */
    talk: (chatId: string | null, q: Question, onStart: (chatId: string) => void, onText: (text: string) => void) => follow(dispatch, chatId, chatId ? `/chats/${chatId}/messages` : "/chats", q, onStart, onText).catch(say),
  };
}
