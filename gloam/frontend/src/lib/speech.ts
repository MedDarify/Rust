"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";

/* The Web Speech API is not in TypeScript's own list yet. This is the part the app uses. */
type Heard = { isFinal: boolean; 0: { transcript: string } };
type Recognition = EventTarget & { lang: string; continuous: boolean; interimResults: boolean; start(): void; stop(): void; abort(): void; onresult: ((e: { resultIndex: number; results: ArrayLike<Heard> }) => void) | null; onend: (() => void) | null; onerror: ((e: { error: string }) => void) | null };
type Maker = new () => Recognition;
const maker = () => (window as unknown as { SpeechRecognition?: Maker; webkitSpeechRecognition?: Maker }).SpeechRecognition ?? (window as unknown as { webkitSpeechRecognition?: Maker }).webkitSpeechRecognition;
const never = () => () => {};
/** Whether this browser can write down what it hears. */
export const useCanListen = () => useSyncExternalStore(never, () => !!maker(), () => false);

const WHY: Record<string, string> = {
  "not-allowed": "The browser may not use the microphone. Allow it next to the address and try again.",
  "service-not-allowed": "The browser may not use the microphone. Allow it next to the address and try again.",
  "audio-capture": "No microphone was found.",
  network: "The browser needs its speech service for this, and could not reach it.",
};

/** Listens and gives back text. `words` is what it hears right now, `onDone` gets a finished sentence. */
export function useListen({ onDone, onProblem, keepOn = false }: { onDone: (text: string) => void; onProblem?: (message: string) => void; keepOn?: boolean }) {
  const [on, setOn] = useState(false);
  const [words, setWords] = useState("");
  const ear = useRef<Recognition | null>(null);
  const calls = useRef({ onDone, onProblem });
  useEffect(() => {
    calls.current = { onDone, onProblem };
  });
  const stop = useCallback(() => ear.current?.stop(), []);
  const start = useCallback(() => {
    const Ear = maker();
    if (!Ear || ear.current) return;
    const e = new Ear();
    e.lang = navigator.language || "en-US";
    e.interimResults = true;
    e.continuous = keepOn;
    e.onresult = ({ resultIndex, results }) => {
      let open = "";
      for (let i = resultIndex; i < results.length; i++) {
        const text = results[i][0].transcript;
        if (results[i].isFinal) calls.current.onDone(text.trim());
        else open += text;
      }
      setWords(open.trim());
    };
    e.onerror = ({ error }) => {
      if (WHY[error]) calls.current.onProblem?.(WHY[error]);
    };
    e.onend = () => {
      ear.current = null;
      setOn(false);
      setWords("");
    };
    ear.current = e;
    try {
      e.start();
      setOn(true);
    } catch {
      ear.current = null;
    }
  }, [keepOn]);
  useEffect(
    () => () => {
      ear.current?.abort();
      ear.current = null;
    },
    [],
  );
  return { on, words, start, stop };
}

/** Reads text aloud with a voice of this computer. */
export function useSpeak() {
  const [on, setOn] = useState(false);
  const hush = useCallback(() => {
    if ("speechSynthesis" in window) speechSynthesis.cancel();
    setOn(false);
  }, []);
  const say = useCallback((text: string, after?: () => void) => {
    if (!("speechSynthesis" in window)) return after?.();
    speechSynthesis.cancel();
    // Chrome stops long texts after some seconds, so it gets one sentence at a time.
    const parts = (text.match(/[^.!?\n]+[.!?]*\s*/g) ?? [text]).map((p) => p.trim()).filter(Boolean);
    if (!parts.length) return after?.();
    setOn(true);
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.lang = "en-US";
      u.rate = 1.04;
      if (i === parts.length - 1) u.onend = () => {
        setOn(false);
        after?.();
      };
      u.onerror = () => setOn(false);
      speechSynthesis.speak(u);
    });
  }, []);
  useEffect(() => hush, [hush]);
  return { on, say, hush };
}
/** How loud the microphone is, from 0 to 1. Only used to move the picture, nothing is recorded. */
export function useLoudness(on: boolean) {
  const level = useRef(0);
  useEffect(() => {
    if (!on || !navigator.mediaDevices?.getUserMedia) return;
    let over = false;
    let end = () => {};
    navigator.mediaDevices.getUserMedia({ audio: true }).then((stream) => {
      const stop = () => stream.getTracks().forEach((t) => t.stop());
      if (over) return stop();
      const audio = new AudioContext();
      const look = audio.createAnalyser();
      look.fftSize = 256;
      audio.createMediaStreamSource(stream).connect(look);
      const data = new Uint8Array(look.fftSize);
      const t = setInterval(() => {
        look.getByteTimeDomainData(data);
        const loud = Math.sqrt(data.reduce((n, v) => n + ((v - 128) / 128) ** 2, 0) / data.length);
        level.current = level.current * 0.6 + Math.min(1, loud * 5) * 0.4;
      }, 40);
      end = () => {
        clearInterval(t);
        stop();
        void audio.close();
        level.current = 0;
      };
    }, () => {});
    return () => {
      over = true;
      end();
    };
  }, [on]);
  return useCallback(() => level.current, []);
}
