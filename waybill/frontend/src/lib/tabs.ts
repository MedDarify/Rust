/** The parts of the settings. The page on the server and the screen in the browser both read this. */
export const TABS = { account: "Your account", company: "Company", people: "People", agents: "Agents", system: "System" } as const;
export type Tab = keyof typeof TABS;
