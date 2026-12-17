import { useDraft } from "./useDraft";
import { settingsKeys } from "./queryKeys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Clapperboard, Loader2, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { HttpError } from "@/services/upload.api";
import {
    getTranscodeSettings,
    getUploadSettings,
    saveTranscodeSettings,
    saveUploadSettings,
    type TranscodeProfile,
    type TranscodeSettingsResponse,
    type UploadSettingsResponse,
    type UploadSettingsValues,
} from "@/services/settings.api";
import { formatBytes, formatTimeAgo } from "@/lib/format";
import { Notice, Row, Section, Select, Toggle } from "./fields";

// Sections saved by a service, per user. Each is loaded and saved on its own:
// if one service is down, the other section still works.

const MB = 1024 * 1024;


// A 409 means someone saved in between: reload, then let the user decide again.
function useSaveErrorHandler(queryKey: readonly string[]) {
    const queryClient = useQueryClient();
    return (err: unknown) => {
        if (err instanceof HttpError && err.status === 409) {
            toast.error("Changed somewhere else", { description: "Loaded the latest values. Check them and save again." });
            void queryClient.invalidateQueries({ queryKey });
            return;
        }
        toast.error("Could not save", { description: err instanceof Error ? err.message : String(err) });
    };
}

function LastSaved({ version, updatedAt, updatedBy }: { version: number; updatedAt: string | null; updatedBy: string | null }) {
    if (version === 0 || !updatedAt) return <span className="mr-auto text-xs text-muted-foreground">Using defaults</span>;
    return (
        <span className="mr-auto text-xs text-muted-foreground">
            Version {version} · saved {formatTimeAgo(updatedAt)}
            {updatedBy ? ` by ${updatedBy}` : ""}
        </span>
    );
}

function LoadState({ isLoading, error, service }: { isLoading: boolean; error: unknown; service: string }) {
    if (isLoading)
        return (
            <div className="flex items-center gap-2 p-5 text-sm text-muted-foreground">
                <Loader2 className="size-4 animate-spin" /> Loading…
            </div>
        );
    return (
        <Notice tone="error">
            Could not reach {service}: {error instanceof Error ? error.message : String(error)}. Your other settings still work.
        </Notice>
    );
}

// ------------------------------------------------------------- upload limits

type UploadDraft = {
    maxFileSizeMB: string; // "" = service limit
    allowedTypes: string; // comma separated, "" = all
    minChunkMB: string;
    maxChunkMB: string;
    dedupEnabled: boolean;
    expiryHours: string;
};

const mbString = (bytes: number | null) => (bytes === null ? "" : String(Math.round((bytes / MB) * 100) / 100));

const uploadDraftOf = ({ settings: s }: UploadSettingsResponse): UploadDraft => ({
    maxFileSizeMB: mbString(s.maxFileSizeBytes),
    allowedTypes: (s.allowedContentTypes ?? []).join(", "),
    minChunkMB: mbString(s.minChunkSize),
    maxChunkMB: mbString(s.maxChunkSize),
    dedupEnabled: s.dedupEnabled,
    expiryHours: String(s.incompleteExpiryHours),
});

// Draft → request body, plus a message per invalid field.
function parseUploadDraft(d: UploadDraft, limits: UploadSettingsResponse["limits"]) {
    const errors: Partial<Record<keyof UploadDraft, string>> = {};
    const optionalBytes = (key: keyof UploadDraft, raw: string, min: number, max: number) => {
        if (raw.trim() === "") return null;
        const n = Number(raw);
        if (!Number.isFinite(n) || n <= 0) {
            errors[key] = "Enter a positive number, or leave empty";
            return null;
        }
        const bytes = Math.round(n * MB);
        if (bytes < min || bytes > max) errors[key] = `Between ${formatBytes(min)} and ${formatBytes(max)}`;
        return bytes;
    };

    const maxFileSizeBytes = optionalBytes("maxFileSizeMB", d.maxFileSizeMB, 1, limits.maxFileSizeBytes);
    const minChunkSize = optionalBytes("minChunkMB", d.minChunkMB, limits.minChunkSize, limits.maxChunkSize);
    const maxChunkSize = optionalBytes("maxChunkMB", d.maxChunkMB, limits.minChunkSize, limits.maxChunkSize);
    if (minChunkSize !== null && maxChunkSize !== null && minChunkSize > maxChunkSize)
        errors.maxChunkMB = "Must be at least the minimum";

    const types = d.allowedTypes
        .split(",")
        .map((t) => t.trim().toLowerCase())
        .filter(Boolean);
    const badType = types.find((t) => !/^[a-z]+\/([a-z0-9+.-]+|\*)$/.test(t));
    if (badType) errors.allowedTypes = `"${badType}" is not a type like video/* or image/png`;

    const hours = Number(d.expiryHours);
    if (!Number.isInteger(hours) || hours < 1 || hours > limits.maxIncompleteExpiryHours)
        errors.expiryHours = `Whole hours, 1 to ${limits.maxIncompleteExpiryHours}`;

    const values: UploadSettingsValues = {
        maxFileSizeBytes,
        allowedContentTypes: types.length ? types : null,
        minChunkSize,
        maxChunkSize,
        dedupEnabled: d.dedupEnabled,
        incompleteExpiryHours: hours,
    };
    return { values, errors };
}

function FieldError({ message }: { message?: string }) {
    return message ? <p className="mt-1 text-xs text-destructive">{message}</p> : null;
}

export function UploadLimitsSection() {
    const queryClient = useQueryClient();
    const query = useQuery({ queryKey: settingsKeys.upload, queryFn: getUploadSettings });
    const [draft, set, discard] = useDraft(query.data, uploadDraftOf);
    const onError = useSaveErrorHandler(settingsKeys.upload);

    const save = useMutation({
        mutationFn: ({ version, values }: { version: number; values: UploadSettingsValues }) => saveUploadSettings(version, values),
        onSuccess: (data) => {
            queryClient.setQueryData(settingsKeys.upload, data);
            void queryClient.invalidateQueries({ queryKey: settingsKeys.history });
            toast.success("Upload limits saved", { description: "They apply to uploads started from now on." });
        },
        onError,
    });

    const data = query.data;
    if (!data || !draft)
        return (
            <Section id="limits" title="Upload limits" description="Rules the server checks when an upload starts." owner="upload-service" icon={ShieldCheck}>
                <LoadState isLoading={query.isLoading} error={query.error} service="upload-service" />
            </Section>
        );

    const { values, errors } = parseUploadDraft(draft, data.limits);
    const valid = Object.keys(errors).length === 0;
    const dirty = JSON.stringify(draft) !== JSON.stringify(uploadDraftOf(data));
    const serviceTypes = data.limits.allowedContentTypes;

    return (
        <Section
            id="limits"
            title="Upload limits"
            description="Rules the server checks when an upload starts. They can only be stricter than the service's own limits."
            owner="upload-service"
            icon={ShieldCheck}
            footer={
                <>
                    <LastSaved {...data.settings} />
                    <Button variant="outline" size="sm" disabled={!dirty || save.isPending} onClick={discard}>
                        Discard
                    </Button>
                    <Button
                        size="sm"
                        disabled={!dirty || !valid || save.isPending}
                        onClick={() => save.mutate({ version: data.settings.version, values })}
                    >
                        {save.isPending && <Loader2 className="size-4 animate-spin" />}
                        Save
                    </Button>
                </>
            }
        >
            <Row label="Largest file" hint={`Empty: the service limit, ${formatBytes(data.limits.maxFileSizeBytes)}.`} htmlFor="limit-size">
                <div className="flex items-center gap-2">
                    <Input id="limit-size" type="number" min={1} placeholder="No extra limit" value={draft.maxFileSizeMB} aria-invalid={!!errors.maxFileSizeMB} onChange={(e) => set({ maxFileSizeMB: e.target.value })} className="w-36" />
                    <span className="text-sm text-muted-foreground">MB</span>
                </div>
                <FieldError message={errors.maxFileSizeMB} />
            </Row>
            <Row
                label="Allowed file types"
                hint={
                    serviceTypes
                        ? `Comma separated. The service itself only accepts: ${serviceTypes.join(", ")}.`
                        : "Comma separated, e.g. video/*, image/png. Empty: every type."
                }
                htmlFor="limit-types"
            >
                <Input id="limit-types" placeholder="All types" value={draft.allowedTypes} aria-invalid={!!errors.allowedTypes} onChange={(e) => set({ allowedTypes: e.target.value })} className="w-64" />
                <FieldError message={errors.allowedTypes} />
            </Row>
            <Row
                label="Chunk size range"
                hint={`The browser's chunk size is adjusted into this range. Empty: ${formatBytes(data.limits.minChunkSize)} minimum, no maximum.`}
                htmlFor="limit-chunk-min"
            >
                <div className="flex items-center gap-2">
                    <Input id="limit-chunk-min" type="number" min={5} placeholder="Min" aria-label="Minimum chunk size in MB" value={draft.minChunkMB} aria-invalid={!!errors.minChunkMB} onChange={(e) => set({ minChunkMB: e.target.value })} className="w-24" />
                    <span className="text-sm text-muted-foreground">to</span>
                    <Input type="number" min={5} placeholder="Max" aria-label="Maximum chunk size in MB" value={draft.maxChunkMB} aria-invalid={!!errors.maxChunkMB} onChange={(e) => set({ maxChunkMB: e.target.value })} className="w-24" />
                    <span className="text-sm text-muted-foreground">MB</span>
                </div>
                <FieldError message={errors.minChunkMB ?? errors.maxChunkMB} />
            </Row>
            <Row label="Skip duplicate files" hint="If the same file is already stored, finish instantly instead of uploading it again." htmlFor="limit-dedup">
                <Toggle id="limit-dedup" label="Skip duplicate files" checked={draft.dedupEnabled} onChange={(v) => set({ dedupEnabled: v })} />
            </Row>
            <Row label="Unfinished uploads expire after" hint={`Up to ${data.limits.maxIncompleteExpiryHours} hours, when storage drops unfinished uploads anyway.`} htmlFor="limit-expiry">
                <div className="flex items-center gap-2">
                    <Input id="limit-expiry" type="number" min={1} max={data.limits.maxIncompleteExpiryHours} value={draft.expiryHours} aria-invalid={!!errors.expiryHours} onChange={(e) => set({ expiryHours: e.target.value })} className="w-24" />
                    <span className="text-sm text-muted-foreground">hours</span>
                </div>
                <FieldError message={errors.expiryHours} />
            </Row>
        </Section>
    );
}

// ------------------------------------------------------------- video quality

type QualityDraft = { profileId: string; autoTranscode: boolean; heights: number[] };

const heightsOf = (p: TranscodeProfile | undefined) => (p ? p.renditions.map((r) => r.height).sort((a, b) => b - a) : []);

const qualityDraftOf = ({ settings: s, profiles }: TranscodeSettingsResponse): QualityDraft => ({
    profileId: s.profileId,
    autoTranscode: s.autoTranscode,
    heights: s.customRenditions ? [...s.customRenditions].sort((a, b) => b - a) : heightsOf(profiles.find((p) => p.id === s.profileId)),
});

const describeProfile = (p: TranscodeProfile) =>
    `${p.renditions.map((r) => `${r.height}p`).join(" / ")} · ${p.ffmpegPreset} encoding · ${p.hlsSegmentSec}s segments`;

export function VideoQualitySection() {
    const queryClient = useQueryClient();
    const query = useQuery({ queryKey: settingsKeys.transcode, queryFn: getTranscodeSettings });
    const [draft, setDraft, discard] = useDraft(query.data, qualityDraftOf);
    const onError = useSaveErrorHandler(settingsKeys.transcode);

    const save = useMutation({
        mutationFn: ({ version, draft, all }: { version: number; draft: QualityDraft; all: number[] }) =>
            saveTranscodeSettings(version, {
                profileId: draft.profileId,
                autoTranscode: draft.autoTranscode,
                // Every height of the profile selected → follow the profile, even if it changes later.
                customRenditions: draft.heights.length === all.length ? null : draft.heights,
            }),
        onSuccess: (data) => {
            queryClient.setQueryData(settingsKeys.transcode, data);
            void queryClient.invalidateQueries({ queryKey: settingsKeys.history });
            toast.success("Video quality saved", { description: "Videos uploaded from now on use it." });
        },
        onError,
    });

    const data = query.data;
    if (!data || !draft)
        return (
            <Section id="quality" title="Video quality" description="What the server makes from your videos." owner="transcode-service" icon={Clapperboard}>
                <LoadState isLoading={query.isLoading} error={query.error} service="transcode-service" />
            </Section>
        );

    const profile = data.profiles.find((p) => p.id === draft.profileId);
    const all = heightsOf(profile);
    const dirty = JSON.stringify(draft) !== JSON.stringify(qualityDraftOf(data));
    const valid = draft.heights.length > 0;
    const toggleHeight = (h: number) =>
        setDraft((d) => ({ ...d, heights: d.heights.includes(h) ? d.heights.filter((x) => x !== h) : [...d.heights, h].sort((a, b) => b - a) }));

    return (
        <Section
            id="quality"
            title="Video quality"
            description="What the server makes from the videos you upload. Already processed videos stay as they are."
            owner="transcode-service"
            icon={Clapperboard}
            footer={
                <>
                    <LastSaved {...data.settings} />
                    <Button variant="outline" size="sm" disabled={!dirty || save.isPending} onClick={discard}>
                        Discard
                    </Button>
                    <Button size="sm" disabled={!dirty || !valid || save.isPending} onClick={() => save.mutate({ version: data.settings.version, draft, all })}>
                        {save.isPending && <Loader2 className="size-4 animate-spin" />}
                        Save
                    </Button>
                </>
            }
        >
            <Row label="Process videos automatically" hint="Off: videos are stored as uploaded, with no streaming versions and no poster." htmlFor="quality-auto">
                <Toggle id="quality-auto" label="Process videos automatically" checked={draft.autoTranscode} onChange={(v) => setDraft({ autoTranscode: v })} />
            </Row>
            <Row label="Profile" hint={profile ? describeProfile(profile) : undefined} htmlFor="quality-profile">
                <Select
                    id="quality-profile"
                    value={draft.profileId}
                    disabled={!draft.autoTranscode}
                    onChange={(id) => setDraft({ profileId: id, heights: heightsOf(data.profiles.find((p) => p.id === id)) })}
                    options={data.profiles.map((p) => ({ value: p.id, label: p.isDefault ? `${p.name} (default)` : p.name }))}
                />
            </Row>
            <Row label="Qualities to make" hint="Fewer qualities process faster and use less storage. Heights above the source video are always skipped.">
                <div className="flex flex-wrap gap-2" role="group" aria-label="Qualities to make">
                    {all.map((h) => {
                        const on = draft.heights.includes(h);
                        return (
                            <button
                                key={h}
                                type="button"
                                aria-pressed={on}
                                disabled={!draft.autoTranscode}
                                onClick={() => toggleHeight(h)}
                                className={`h-9 rounded-md border px-3 text-sm font-medium transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 outline-none disabled:opacity-50 ${on ? "border-primary bg-primary text-primary-foreground" : "bg-transparent text-muted-foreground"}`}
                            >
                                {h}p
                            </button>
                        );
                    })}
                </div>
                {!valid && <p className="mt-1 text-xs text-destructive">Pick at least one quality</p>}
            </Row>
        </Section>
    );
}
