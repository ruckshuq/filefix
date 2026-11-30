// In-memory hand-off of files dropped on the homepage to the chosen tool page.
let pending: File[] = [];
export const setPendingFiles = (f: File[]) => { pending = f; };
export const takePendingFiles = () => { const f = pending; pending = []; return f; };
