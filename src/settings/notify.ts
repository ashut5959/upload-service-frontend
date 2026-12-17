// Browser notifications for "upload done" / "video ready". Permission is
// asked for from the Settings page (it needs a click); here we only show one
// when it was granted, and never throw.
export function notificationsSupported() {
    return typeof window !== "undefined" && "Notification" in window;
}

export async function requestNotificationPermission(): Promise<NotificationPermission | "unsupported"> {
    if (!notificationsSupported()) return "unsupported";
    if (Notification.permission !== "default") return Notification.permission;
    try {
        return await Notification.requestPermission();
    } catch {
        return Notification.permission;
    }
}

export function notify(title: string, body: string) {
    if (!notificationsSupported() || Notification.permission !== "granted") return;
    try {
        new Notification(title, { body, tag: `${title}:${body}` });
    } catch {
        // some mobile browsers only allow notifications from a service worker
    }
}
