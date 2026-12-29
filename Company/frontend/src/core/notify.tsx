"use client";

import { createContext, useCallback, useContext, useMemo, useState } from "react";

import {
  Notification,
  NotificationViewport,
  type NotificationStatus,
} from "@/components/boardui/Notification";
import { errorText } from "./http";

interface Toast {
  id: number;
  status: NotificationStatus;
  title: string;
  description?: string;
}

interface Notify {
  success: (title: string, description?: string) => void;
  error: (title: string, error: unknown) => void;
}

const NotifyContext = createContext<Notify | null>(null);
let nextId = 0;

/** Short messages in the corner after an action. */
export function NotifyProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const add = useCallback((toast: Omit<Toast, "id">) => {
    setToasts((current) => [...current.slice(-3), { ...toast, id: nextId++ }]);
  }, []);
  const notify = useMemo<Notify>(
    () => ({
      success: (title, description) => add({ status: "success", title, description }),
      error: (title, error) => add({ status: "error", title, description: errorText(error) }),
    }),
    [add],
  );

  return (
    <NotifyContext.Provider value={notify}>
      {children}
      <NotificationViewport>
        {toasts.map((toast) => (
          <Notification
            key={toast.id}
            status={toast.status}
            title={toast.title}
            description={toast.description}
            autoDismissDuration={toast.status === "error" ? 9000 : 4500}
            onDismiss={() => setToasts((current) => current.filter((item) => item.id !== toast.id))}
          />
        ))}
      </NotificationViewport>
    </NotifyContext.Provider>
  );
}

export function useNotify(): Notify {
  const value = useContext(NotifyContext);
  if (!value) throw new Error("useNotify needs a NotifyProvider above it.");
  return value;
}
