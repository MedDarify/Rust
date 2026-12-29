/** An error from the server, in words a person can read. `field` names the input it belongs to. */
export type Problem = { status: number; message: string; field?: string };

const isProblem = (e: unknown): e is Problem => typeof e === "object" && e !== null && "message" in e && "status" in e;

/** The text of anything that can go wrong with a request. */
export const messageOf = (e: unknown) => (isProblem(e) ? e.message : "Something went wrong. Try again.");
export const errorOf = (e: unknown, ...fields: string[]) => (isProblem(e) && e.field && fields.includes(e.field) ? e.message : undefined);
/** The text of an error that belongs to none of these fields. */
export const otherError = (e: unknown, fields: string[]) => (e && !(isProblem(e) && e.field && fields.includes(e.field)) ? messageOf(e) : undefined);
export const statusOf = (e: unknown) => (isProblem(e) ? e.status : undefined);
