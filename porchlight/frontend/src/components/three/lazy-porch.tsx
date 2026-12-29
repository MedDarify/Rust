"use client";

import dynamic from "next/dynamic";

/** Three.js is big, so it is loaded after the words are on the screen. */
export const LazyPorch = dynamic(() => import("./porch").then((m) => m.Porch), { ssr: false });
