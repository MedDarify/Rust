/** The parts of the settings. The page on the server and the screen in the browser both read this. */
export const TABS = { account: "Your account", people: "People", company: "Company", roles: "Roles", activity: "Activity", services: "Services" } as const;
export type Tab = keyof typeof TABS;
