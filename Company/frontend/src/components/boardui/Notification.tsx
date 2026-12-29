"use client";

// Adapted from BoardUI's free Notification component
// (https://www.boardui.com/components/notification): same card, countdown bar
// and stacking motion, using this project's colors, buttons and icons.

import { AnimatePresence, motion } from "motion/react";
import { Bell, CircleAlert, CircleCheck, Info, X, type LucideIcon } from "lucide-react";
import { Children, isValidElement, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

export type NotificationStatus = "neutral" | "information" | "success" | "error";

const STATUS: Record<NotificationStatus, { icon: LucideIcon; className: string }> = {
  neutral: { icon: Bell, className: "bg-muted text-muted-foreground" },
  information: { icon: Info, className: "bg-brand/15 text-foreground" },
  success: { icon: CircleCheck, className: "bg-good/15 text-good" },
  error: { icon: CircleAlert, className: "bg-destructive/10 text-destructive" },
};

interface NotificationProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  timestamp?: React.ReactNode;
  status?: NotificationStatus;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  /** Closes by itself after this many milliseconds; pauses under the pointer or focus. */
  autoDismissDuration?: number;
  onDismiss?: () => void;
  className?: string;
}

export function Notification({
  title,
  description,
  timestamp,
  status = "neutral",
  icon,
  actions,
  autoDismissDuration = 0,
  onDismiss,
  className,
}: NotificationProps) {
  const [dismissed, setDismissed] = useState(false);
  const [paused, setPaused] = useState(false);
  const bar = useRef<HTMLSpanElement>(null);
  const countdown = useRef<Animation | null>(null);
  const Icon = icon ?? STATUS[status].icon;

  // The bar is the timer: when it has run out, the card leaves.
  useEffect(() => {
    if (!autoDismissDuration || !bar.current) return;
    const animation = bar.current.animate(
      [{ transform: "scaleX(1)" }, { transform: "scaleX(0)" }],
      { duration: autoDismissDuration, easing: "linear", fill: "forwards" },
    );
    animation.onfinish = () => setDismissed(true);
    countdown.current = animation;
    return () => {
      animation.onfinish = null;
      animation.cancel();
    };
  }, [autoDismissDuration]);

  useEffect(() => {
    if (paused) countdown.current?.pause();
    else if (countdown.current?.playState === "paused") countdown.current.play();
  }, [paused]);

  return (
    <AnimatePresence onExitComplete={onDismiss}>
      {!dismissed && (
        <motion.div
          role={status === "error" ? "alert" : "status"}
          initial={{ opacity: 0, y: 12, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 8, scale: 0.96, transition: { duration: 0.18 } }}
          transition={{ duration: 0.25, ease: "easeOut" }}
          onPointerEnter={() => setPaused(true)}
          onPointerLeave={() => setPaused(false)}
          onFocus={() => setPaused(true)}
          onBlur={() => setPaused(false)}
          className={cn(
            "relative flex w-full items-start gap-3 overflow-hidden rounded-2xl border bg-popover p-4 pe-11 text-popover-foreground shadow-lg",
            className,
          )}
        >
          <span
            className={cn(
              "flex size-10 shrink-0 items-center justify-center rounded-full",
              STATUS[status].className,
            )}
          >
            <Icon aria-hidden className="size-5" />
          </span>
          <div className={cn("flex min-w-0 flex-1 flex-col gap-1", !description && !actions && "self-center")}>
            <div className="flex flex-wrap items-baseline gap-x-2">
              <p className="text-sm font-medium">{title}</p>
              {timestamp && <span className="text-xs text-muted-foreground">{timestamp}</span>}
            </div>
            {description && (
              <p className="text-sm break-words text-muted-foreground">{description}</p>
            )}
            {actions && <div className="mt-1.5 flex flex-wrap gap-2">{actions}</div>}
          </div>
          <Button
            variant="ghost"
            size="icon-xs"
            aria-label="Dismiss"
            onClick={() => setDismissed(true)}
            className="absolute end-3 top-3"
          >
            <X />
          </Button>
          {autoDismissDuration > 0 && (
            <span
              ref={bar}
              aria-hidden
              className="absolute inset-x-0 bottom-0 h-[3px] origin-left bg-primary"
            />
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

const subscribe = () => () => {};

/** Holds the stack in the bottom corner. Cards slide together as others leave. */
export function NotificationViewport({ children }: { children?: React.ReactNode }) {
  const mounted = useSyncExternalStore(subscribe, () => true, () => false);
  if (!mounted) return null;

  return createPortal(
    <div
      aria-label="Messages"
      role="region"
      className="pointer-events-none fixed end-3 bottom-3 z-100 flex w-[min(400px,calc(100vw-24px))] flex-col gap-3 sm:end-6 sm:bottom-6"
    >
      <AnimatePresence initial={false} mode="popLayout">
        {Children.toArray(children).map((child, index) => (
          <motion.div
            layout
            key={isValidElement(child) && child.key !== null ? child.key : index}
            className="pointer-events-auto w-full"
            transition={{ layout: { type: "spring", stiffness: 520, damping: 42, mass: 0.7 } }}
          >
            {child}
          </motion.div>
        ))}
      </AnimatePresence>
    </div>,
    document.body,
  );
}
