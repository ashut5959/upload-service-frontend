import { useState } from "react";

// Editable copy of `base`. While `base` stays the same object the edits are
// kept; once it changes (saved, refetched, another tab) the draft starts over
// from the new base. No effect needed: the draft is derived during render.
export function useDraft<B, D>(base: B | undefined, derive: (base: B) => D) {
    const [edit, setEdit] = useState<{ base: B; draft: D } | null>(null);
    const draft = base === undefined ? null : edit && edit.base === base ? edit.draft : derive(base);

    const update = (patch: Partial<D> | ((d: D) => D)) => {
        if (base === undefined || draft === null) return;
        const next = typeof patch === "function" ? patch(draft) : { ...draft, ...patch };
        setEdit({ base, draft: next });
    };
    const reset = () => setEdit(null);

    return [draft, update, reset] as const;
}
