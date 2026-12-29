"use client";

import { Check, Minus } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useState } from "react";

import { navigation } from "@/config/navigation";
import { PERMISSION_LABEL } from "@/constant/labels";
import { ROLE_GUIDE } from "@/constant/roles";
import { cn } from "@/lib/utils";

/** Built from the app's own menu and permissions, so it shows what people really get. */
export default function Roles() {
  const [picked, setPicked] = useState(ROLE_GUIDE[1].name);
  const role = ROLE_GUIDE.find((item) => item.name === picked) ?? ROLE_GUIDE[0];
  const menu = navigation
    .map((group) => ({
      ...group,
      items: group.items.filter((item) => !item.superOnly && (!item.needs || role.permissions.includes(item.needs))),
    }))
    .filter((group) => group.items.length > 0);

  return (
    <section id="roles" className="scroll-mt-20">
      <div className="mx-auto max-w-[88rem] px-3 py-20 sm:px-6">
        <h2 className="max-w-4xl px-3 font-display text-5xl leading-[1.02] font-medium tracking-tight text-balance sm:px-10 sm:text-7xl">
          Everyone gets the app that fits their job.
        </h2>
        <p className="mt-6 max-w-xl px-3 text-lg leading-relaxed text-muted-foreground sm:px-10">
          Pick a role to see their menu and what they can do. Anyone can also get a single extra permission.
        </p>

        <fieldset className="mt-10 flex w-fit max-w-full flex-wrap gap-1 rounded-[1.75rem] bg-card p-1.5 sm:mx-10">
          <legend className="sr-only">Role</legend>
          {ROLE_GUIDE.map((item) => (
            <label
              key={item.name}
              className={cn(
                "relative cursor-pointer rounded-full px-5 py-2.5 text-sm font-medium transition-colors has-focus-visible:ring-2 has-focus-visible:ring-ring",
                item.name === role.name ? "text-primary-foreground" : "hover:bg-muted",
              )}
            >
              <input
                type="radio"
                name="role-guide"
                className="sr-only"
                checked={item.name === role.name}
                onChange={() => setPicked(item.name)}
              />
              {item.name === role.name && (
                <motion.span
                  aria-hidden
                  layoutId="role-guide"
                  transition={{ type: "spring", stiffness: 480, damping: 40 }}
                  className="absolute inset-0 rounded-full bg-primary"
                />
              )}
              <span className="relative">{item.label}</span>
            </label>
          ))}
        </fieldset>

        <div className="mt-3 grid gap-3 lg:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
          <div className="tile-ink rounded-[2rem] p-6 sm:min-h-96 sm:p-9">
            <h3 className="font-display text-2xl font-medium tracking-tight">Their menu</h3>
            <ul className="mt-6 flex flex-wrap gap-2">
              <AnimatePresence initial={false} mode="popLayout">
                {menu.flatMap((group) =>
                  group.items.map(({ href, label, icon: Icon }) => (
                    <motion.li
                      key={href}
                      layout
                      initial={{ opacity: 0, scale: 0.8 }}
                      animate={{ opacity: 1, scale: 1 }}
                      exit={{ opacity: 0, scale: 0.8 }}
                      transition={{ duration: 0.2 }}
                      className={cn(
                        "flex h-11 items-center gap-2.5 rounded-full px-4 text-sm font-medium",
                        href === "/dashboard" ? "bg-signal text-ink" : "bg-white/10",
                      )}
                    >
                      <Icon aria-hidden className="size-4 shrink-0" />
                      {label}
                    </motion.li>
                  )),
                )}
              </AnimatePresence>
            </ul>
          </div>
          <div className="rounded-[2rem] bg-card p-6 sm:p-9" aria-live="polite">
            <h3 className="font-display text-3xl font-medium tracking-tight">{role.label}</h3>
            <p className="mt-2 max-w-md text-muted-foreground">{role.text}</p>
            <ul className="mt-6 grid gap-x-8 gap-y-3 md:grid-cols-2">
              {ROLE_GUIDE[0].permissions.map((permission) => {
                const allowed = role.permissions.includes(permission);
                return (
                  <li key={permission} className={cn("flex items-center gap-3 text-sm", !allowed && "text-muted-foreground")}>
                    <span
                      className={cn(
                        "grid size-6 shrink-0 place-items-center rounded-full transition-colors",
                        allowed ? "bg-brand text-brand-foreground" : "bg-muted text-muted-foreground",
                      )}
                    >
                      {allowed ? <Check aria-hidden className="size-3.5" /> : <Minus aria-hidden className="size-3.5" />}
                    </span>
                    <span className="sr-only">{allowed ? "Can" : "Can't"}: </span>
                    {PERMISSION_LABEL[permission]}
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>
    </section>
  );
}
