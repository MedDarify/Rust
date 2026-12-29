"use client";

import { Accordion as AccordionPrimitive } from "@base-ui/react/accordion";
import { Plus } from "lucide-react";

import { cn } from "@/lib/utils";

export function Accordion({ className, ...props }: AccordionPrimitive.Root.Props) {
  return <AccordionPrimitive.Root className={cn("divide-y border-y", className)} {...props} />;
}

export function AccordionItem({
  value,
  title,
  children,
}: {
  value: number;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <AccordionPrimitive.Item value={value}>
      <AccordionPrimitive.Header>
        <AccordionPrimitive.Trigger className="group flex w-full items-center justify-between gap-6 rounded-md py-5 text-left text-lg font-medium outline-none hover:text-primary focus-visible:ring-2 focus-visible:ring-ring">
          {title}
          <Plus
            aria-hidden
            className="size-5 shrink-0 text-muted-foreground transition-transform duration-200 group-data-panel-open:rotate-45 motion-reduce:transition-none"
          />
        </AccordionPrimitive.Trigger>
      </AccordionPrimitive.Header>
      <AccordionPrimitive.Panel className="h-(--accordion-panel-height) overflow-hidden transition-[height] duration-200 ease-out data-ending-style:h-0 data-starting-style:h-0 motion-reduce:transition-none">
        <div className="max-w-prose pr-10 pb-6 leading-relaxed text-muted-foreground">{children}</div>
      </AccordionPrimitive.Panel>
    </AccordionPrimitive.Item>
  );
}
