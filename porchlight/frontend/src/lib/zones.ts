/** Every time zone this browser knows, with the one in use first if the browser does not know it. */
export function zones(now: string) {
  const all = Intl.supportedValuesOf("timeZone");
  return (all.includes(now) ? all : [now, ...all]).map((z) => ({ value: z, label: z.replace(/_/g, " ").replace("/", ", ") }));
}
