const levels = [
  {
    name: "Company",
    text: "The top of your structure. Everything below belongs to one company.",
  },
  {
    name: "Buildings",
    text: "Each company has buildings, each with its own address.",
  },
  {
    name: "Departments",
    text: "Departments sit inside a building and can name an admin, a manager and a product owner.",
  },
  {
    name: "Employees",
    text: "Every person belongs to a company, a building and a department, and has a username, email and roles.",
  },
  {
    name: "Tasks",
    text: "Work handed from one employee to another, tracked as to do, in progress or done.",
  },
];

export default function Structure() {
  return (
    <section
      id="structure"
      className="border-t border-line bg-vellum dark:border-zinc-800 dark:bg-zinc-900/40"
    >
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className="max-w-sm font-display text-4xl font-semibold leading-tight tracking-tight text-ink dark:text-zinc-50">
            From company to task, one structure.
          </h2>
          <p className="mt-5 max-w-sm text-lg leading-relaxed text-slate dark:text-zinc-400">
            Everything hangs off the company you create. Each level has its own page, so you always
            know where something lives.
          </p>
        </div>

        <ol>
          {levels.map((level, index) => (
            <li
              key={level.name}
              className="group border-t border-ink/20 py-5 transition-colors last:border-b hover:border-signal dark:border-zinc-800 dark:hover:border-signal"
              style={{ paddingLeft: `${index * 1.25}rem` }}
            >
              <div className="flex items-baseline gap-3">
                <span className="font-mono text-xs font-medium text-slate dark:text-zinc-500">
                  0{index + 1}
                </span>
                <h3 className="font-display text-2xl font-semibold text-ink dark:text-zinc-50">
                  {level.name}
                </h3>
              </div>
              <p className="mt-1.5 max-w-md pl-7 text-slate dark:text-zinc-400">{level.text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}