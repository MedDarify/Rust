import { TiltStackScroll } from "@/components/motion/TiltStackScroll";
import { cn } from "@/lib/utils";

const levels = [
  {
    name: "Company",
    text: "The top of your structure. Everything below belongs to one company.",
    example: "Atlas Facilities",
    look: "bg-ink text-paper dark:bg-[#1c2520]",
  },
  {
    name: "Buildings",
    text: "Each company has buildings, each with its own address.",
    example: "Casablanca HQ",
    look: "bg-[#0a4a29] text-paper",
  },
  {
    name: "Departments",
    text: "Departments sit inside a building and can name an admin, a manager and a product owner.",
    example: "Maintenance",
    look: "bg-[#2ddb7a] text-ink",
  },
  {
    name: "People",
    text: "Every person belongs to a company, a building and a department, and has a username, email and roles.",
    example: "Salma Idrissi",
    look: "bg-[#bff3d5] text-ink",
  },
  {
    name: "Tasks",
    text: "Work handed from one person to another, tracked as to do, in progress or done.",
    example: "Inspect the lift",
    look: "bg-white text-ink",
  },
];

export default function Structure() {
  return (
    <section
      id="structure"
      className="scroll-mt-16"
    >
      <TiltStackScroll
        heading={
          <>
            <h2 className="max-w-sm font-display text-4xl leading-[1.05] font-medium tracking-tight sm:text-5xl">
              From company to task, one structure.
            </h2>
            <p className="mt-4 max-w-sm leading-relaxed text-muted-foreground sm:text-lg md:mt-5">
              Everything hangs off the company you create. Each level has its own page, so you
              always know where something lives.
            </p>
          </>
        }
        cards={levels.map((level, index) => ({
          id: level.name,
          content: (
            <article
              className={cn("flex h-full flex-col justify-between gap-8 rounded-3xl p-6 sm:p-9", level.look)}
            >
              <div>
                <h3 className="font-display text-5xl font-medium tracking-tight sm:text-7xl">
                  {level.name}
                </h3>
                <p className="mt-3 max-w-md sm:text-lg">{level.text}</p>
              </div>
              {/* The path so far, one level longer on every card. */}
              <p className="flex flex-wrap gap-x-2 gap-y-1 text-sm">
                {levels.slice(0, index + 1).map((step, position) => (
                  <span key={step.name} className={position === index ? "font-semibold" : "opacity-75"}>
                    {step.example}
                    {position < index && " /"}
                  </span>
                ))}
              </p>
            </article>
          ),
        }))}
      />
    </section>
  );
}
