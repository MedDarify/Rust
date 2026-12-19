const roles = [
  { name: "Super admin", text: "Full access to the whole system." },
  { name: "HR manager", text: "Employees, contracts, vacation policy and approvals." },
  { name: "Finance manager", text: "Salaries, payslips and payments." },
  { name: "Facility manager", text: "Buildings, services and maintenance." },
  { name: "Team lead", text: "Manages a team and approves its vacation requests." },
  { name: "Employee", text: "Own profile, payslips and vacation requests." },
];

export default function Roles() {
  return (
    <section
      id="roles"
      className="border-t border-line bg-vellum dark:border-zinc-800 dark:bg-zinc-900/40"
    >
      <div className="mx-auto grid max-w-6xl gap-12 px-5 py-20 md:grid-cols-[1fr_1.4fr]">
        <div>
          <h2 className="max-w-sm font-display text-4xl font-semibold leading-tight tracking-tight text-ink dark:text-zinc-50">
            Six roles ready on day one.
          </h2>
          <p className="mt-5 max-w-sm text-lg leading-relaxed text-slate dark:text-zinc-400">
            Give each person the role that matches their job. You can also grant single permissions,
            such as reading tasks, assigning tasks or managing a department.
          </p>
        </div>

        <dl className="grid gap-x-8 gap-y-6 sm:grid-cols-2">
          {roles.map((role) => (
            <div
              key={role.name}
              className="border-t border-ink/25 pt-4 transition-colors hover:border-signal dark:border-zinc-800 dark:hover:border-signal"
            >
              <dt className="font-display text-xl font-semibold text-ink dark:text-zinc-50">
                {role.name}
              </dt>
              <dd className="mt-1 text-slate dark:text-zinc-400">{role.text}</dd>
            </div>
          ))}
        </dl>
      </div>
    </section>
  );
}