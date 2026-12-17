import { useState } from "react";
import { useDraft } from "./useDraft";
import { Bell, MonitorSmartphone, Palette, PlayCircle, RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { useTheme } from "@/components/context/theamProvider";
import {
    CLIENT_LIMITS,
    resetClientSettings,
    saveClientSettings,
    useClientSettings,
    type ClientSettings,
    type PlayerQuality,
} from "@/settings/clientSettings";
import { notificationsSupported, requestNotificationPermission } from "@/settings/notify";
import { Notice, Row, Section, Select, Toggle } from "./fields";

// Sections saved in this browser only (localStorage).

type NumberKey = keyof typeof CLIENT_LIMITS;
const NUMBER_FIELDS: Array<{ key: NumberKey; label: string; hint: string; unit?: string }> = [
    { key: "chunkSizeMB", label: "Chunk size", unit: "MB", hint: "Smaller chunks lose less on a bad connection; bigger ones are faster on a good one. The server may adjust it to your upload limits." },
    { key: "chunkConcurrency", label: "Parallel chunks per file", hint: "How many pieces of one file upload at the same time." },
    { key: "parallelFiles", label: "Files at once", hint: "How many files upload at the same time. The rest wait in the queue." },
    { key: "maxRetries", label: "Retries per chunk", hint: "Attempts before a chunk, and so the upload, counts as failed." },
];

const draftOf = (s: ClientSettings) =>
    Object.fromEntries(NUMBER_FIELDS.map(({ key }) => [key, String(s[key])])) as Record<NumberKey, string>;

const fieldError = (key: NumberKey, raw: string) => {
    const n = Number(raw);
    const { min, max } = CLIENT_LIMITS[key];
    if (raw.trim() === "" || !Number.isInteger(n)) return "Enter a whole number";
    if (n < min || n > max) return `Between ${min} and ${max}`;
    return null;
};

export function BrowserUploadSection() {
    const settings = useClientSettings();
    // Saved elsewhere (another tab, Reset) → the draft follows the stored values.
    const [draftOrNull, setDraft, discard] = useDraft(settings, draftOf);
    const draft = draftOrNull!;

    const errors = Object.fromEntries(NUMBER_FIELDS.map(({ key }) => [key, fieldError(key, draft[key])])) as Record<NumberKey, string | null>;
    const valid = Object.values(errors).every((e) => e === null);
    const dirty = NUMBER_FIELDS.some(({ key }) => Number(draft[key]) !== settings[key]);

    const save = () => {
        saveClientSettings(Object.fromEntries(NUMBER_FIELDS.map(({ key }) => [key, Number(draft[key])])));
        toast.success("Upload settings saved", { description: "New uploads use them right away." });
    };

    const reset = () => {
        resetClientSettings();
        toast.message("Browser settings reset to defaults");
    };

    return (
        <Section
            id="upload"
            title="Upload"
            description="How this browser sends files. Applies to uploads started after you save."
            owner="This browser"
            icon={MonitorSmartphone}
            footer={
                <>
                    <Button variant="ghost" size="sm" onClick={reset}>
                        <RotateCcw className="size-4" />
                        Reset all browser settings
                    </Button>
                    <Button variant="outline" size="sm" disabled={!dirty} onClick={discard}>
                        Discard
                    </Button>
                    <Button size="sm" disabled={!dirty || !valid} onClick={save}>
                        Save
                    </Button>
                </>
            }
        >
            {NUMBER_FIELDS.map(({ key, label, hint, unit }) => (
                <Row key={key} label={label} hint={hint} htmlFor={`client-${key}`}>
                    <div className="flex items-center gap-2">
                        <Input
                            id={`client-${key}`}
                            type="number"
                            inputMode="numeric"
                            min={CLIENT_LIMITS[key].min}
                            max={CLIENT_LIMITS[key].max}
                            value={draft[key]}
                            aria-invalid={!!errors[key]}
                            onChange={(e) => setDraft({ [key]: e.target.value })}
                            className="w-28"
                        />
                        {unit && <span className="text-sm text-muted-foreground">{unit}</span>}
                    </div>
                    {errors[key] && <p className="mt-1 text-xs text-destructive">{errors[key]}</p>}
                </Row>
            ))}
            <Row label="Adaptive speed" hint="Use fewer parallel chunks on slow or data-saver connections." htmlFor="client-adaptive">
                <Toggle id="client-adaptive" label="Adaptive speed" checked={settings.adaptiveSpeed} onChange={(v) => saveClientSettings({ adaptiveSpeed: v })} />
            </Row>
            <Row label="Start uploads automatically" hint="Off: added files wait until you press Start." htmlFor="client-autostart">
                <Toggle id="client-autostart" label="Start uploads automatically" checked={settings.autoStart} onChange={(v) => saveClientSettings({ autoStart: v })} />
            </Row>
            <Row
                label="Wi-Fi only"
                hint="Hold automatic uploads on mobile data. Only browsers that report the connection type (mostly Chrome on Android) can tell."
                htmlFor="client-wifi"
            >
                <Toggle id="client-wifi" label="Wi-Fi only" checked={settings.wifiOnly} onChange={(v) => saveClientSettings({ wifiOnly: v })} />
            </Row>
        </Section>
    );
}

export function AppearanceSection() {
    const settings = useClientSettings();
    const { theme, setTheme } = useTheme();
    return (
        <Section id="appearance" title="Appearance" description="Saved as soon as you change it." owner="This browser" icon={Palette}>
            <Row label="Theme" htmlFor="client-theme">
                <Select
                    id="client-theme"
                    value={theme}
                    onChange={setTheme}
                    options={[
                        { value: "system", label: "Same as system" },
                        { value: "light", label: "Light" },
                        { value: "dark", label: "Dark" },
                    ]}
                />
            </Row>
            <Row label="File sizes" hint="1 KB = 1024 bytes (what most operating systems show) or 1000 bytes." htmlFor="client-units">
                <Select
                    id="client-units"
                    value={settings.sizeUnit}
                    onChange={(v) => saveClientSettings({ sizeUnit: v })}
                    options={[
                        { value: "binary", label: "1 KB = 1024 bytes" },
                        { value: "decimal", label: "1 KB = 1000 bytes" },
                    ]}
                />
            </Row>
        </Section>
    );
}

const QUALITY_OPTIONS: Array<{ value: PlayerQuality; label: string }> = [
    { value: "auto", label: "Auto (adapts to your connection)" },
    { value: "1080", label: "1080p" },
    { value: "720", label: "720p" },
    { value: "480", label: "480p" },
    { value: "360", label: "360p" },
];

export function PlayerSection() {
    const settings = useClientSettings();
    return (
        <Section id="player" title="Player" description="Used when a video opens. You can still change quality while watching." owner="This browser" icon={PlayCircle}>
            <Row label="Default quality" hint="If a video has no stream at that height, the next lower one is used." htmlFor="client-quality">
                <Select id="client-quality" value={settings.playerQuality} onChange={(v) => saveClientSettings({ playerQuality: v })} options={QUALITY_OPTIONS} />
            </Row>
            <Row label="Autoplay" hint="Start playing as soon as a video opens. Browsers may start it muted." htmlFor="client-autoplay">
                <Toggle id="client-autoplay" label="Autoplay" checked={settings.autoplay} onChange={(v) => saveClientSettings({ autoplay: v })} />
            </Row>
        </Section>
    );
}

export function NotificationsSection() {
    const settings = useClientSettings();
    const supported = notificationsSupported();
    const [permission, setPermission] = useState(() => (supported ? Notification.permission : "unsupported"));

    const setNotify = async (on: boolean) => {
        if (!on) return saveClientSettings({ notifyOnComplete: false });
        const result = await requestNotificationPermission();
        setPermission(result);
        if (result === "granted") saveClientSettings({ notifyOnComplete: true });
        else toast.error("Notifications are blocked", { description: "Allow them for this site in your browser settings, then try again." });
    };

    return (
        <Section id="notifications" title="Notifications" description="Saved as soon as you change it." owner="This browser" icon={Bell}>
            <Row label="Notify when done" hint="A browser notification when an upload finishes and when a video is ready to stream." htmlFor="client-notify">
                <Toggle
                    id="client-notify"
                    label="Notify when done"
                    disabled={!supported}
                    checked={settings.notifyOnComplete && permission === "granted"}
                    onChange={setNotify}
                />
            </Row>
            {!supported && <Notice>This browser does not support notifications.</Notice>}
            {supported && permission === "denied" && (
                <Notice tone="warning">Notifications are blocked for this site. Allow them in your browser's site settings.</Notice>
            )}
            <Row label="Warn before closing" hint="Ask before you close or reload the tab while a file is uploading." htmlFor="client-warn">
                <Toggle id="client-warn" label="Warn before closing" checked={settings.warnOnClose} onChange={(v) => saveClientSettings({ warnOnClose: v })} />
            </Row>
        </Section>
    );
}

