/** Text of a form field, trimmed. */
export const text = (form: FormData, name: string) => String(form.get(name) ?? "").trim();

/** Same, but `undefined` when left empty. */
export const optional = (form: FormData, name: string) => text(form, name) || undefined;
