import { AppearanceSection, BrowserUploadSection, NotificationsSection, PlayerSection } from "./BrowserSections";
import { UploadLimitsSection, VideoQualitySection } from "./ServerSections";
import { HistorySection, StatusSection } from "./StatusSections";
import { ActivitySection, PasswordSection, SessionsSection } from "./SecuritySections";

// Settings, grouped by who owns them: this browser (localStorage),
// upload-service (upload limits) and transcode-service (video quality).
const LINKS = [
    { id: "upload", label: "Upload" },
    { id: "limits", label: "Upload limits" },
    { id: "quality", label: "Video quality" },
    { id: "password", label: "Password" },
    { id: "sessions", label: "Sessions" },
    { id: "activity", label: "Security log" },
    { id: "appearance", label: "Appearance" },
    { id: "player", label: "Player" },
    { id: "notifications", label: "Notifications" },
    { id: "status", label: "Status" },
    { id: "history", label: "History" },
];

export default function SettingsPage() {
    return (
        <div className="mx-auto flex max-w-3xl flex-col gap-6">
            <div>
                <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
                <p className="text-sm text-muted-foreground">
                    Browser settings apply to this device only. Upload limits and video quality are saved on the server for your account.
                </p>
                <nav aria-label="Settings sections" className="mt-4 flex gap-2 overflow-x-auto pb-1">
                    {LINKS.map((l) => (
                        <a
                            key={l.id}
                            href={`#${l.id}`}
                            onClick={(e) => {
                                // Hash routing is not used here; scroll without changing the route.
                                e.preventDefault();
                                document.getElementById(l.id)?.scrollIntoView({ behavior: "smooth", block: "start" });
                            }}
                            className="shrink-0 rounded-full border px-3 py-1.5 text-sm text-muted-foreground hover:bg-muted hover:text-foreground"
                        >
                            {l.label}
                        </a>
                    ))}
                </nav>
            </div>
            <BrowserUploadSection />
            <UploadLimitsSection />
            <VideoQualitySection />
            <PasswordSection />
            <SessionsSection />
            <ActivitySection />
            <AppearanceSection />
            <PlayerSection />
            <NotificationsSection />
            <StatusSection />
            <HistorySection />
        </div>
    );
}
