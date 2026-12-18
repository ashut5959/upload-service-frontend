// react-query keys of the server-side settings sections.
export const settingsKeys = {
    upload: ["settings", "upload"] as const,
    transcode: ["settings", "transcode"] as const,
    history: ["settings", "history"] as const,
    sessions: ["auth", "sessions"] as const,
    activity: ["auth", "activity"] as const,
};
