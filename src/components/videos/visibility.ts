import type { ComponentType } from "react";
import { Globe, Link2, Lock } from "lucide-react";
import type { VideoVisibility } from "@/services/video.api";

export const VISIBILITY_OPTIONS: { value: VideoVisibility; label: string; hint: string; icon: ComponentType<{ className?: string }> }[] = [
    { value: "public", label: "Public", hint: "Shown on the Videos page; anyone can watch.", icon: Globe },
    { value: "unlisted", label: "Unlisted", hint: "Hidden from the Videos page; anyone with the link can watch.", icon: Link2 },
    { value: "private", label: "Private", hint: "Only you can watch: signed in, or in the browser you uploaded it from.", icon: Lock },
];

export const VISIBILITY_META = Object.fromEntries(VISIBILITY_OPTIONS.map((o) => [o.value, o])) as Record<
    VideoVisibility,
    (typeof VISIBILITY_OPTIONS)[number]
>;
