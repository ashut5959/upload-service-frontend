import { useEffect, useState } from "react";
import { toast } from "sonner";

type NetworkOptions = {
    onOffline?: () => void;
    onOnline?: () => void;
    notify?: boolean;
};

export function useNetworkStatus(options?: NetworkOptions) {
    const [isOnline, setIsOnline] = useState<boolean>(
        typeof navigator !== "undefined" ? navigator.onLine : true
    );

    useEffect(() => {
        const handleOnline = () => {
            setIsOnline(true);

            if (options?.notify !== false) {
                toast.success("Network online", {
                    description: "Resuming uploads",
                });
            }

            options?.onOnline?.();
        };

        const handleOffline = () => {
            setIsOnline(false);

            if (options?.notify !== false) {
                toast.error("Network offline", {
                    description: "Uploads paused",
                });
            }

            options?.onOffline?.();
        };

        window.addEventListener("online", handleOnline);
        window.addEventListener("offline", handleOffline);

        return () => {
            window.removeEventListener("online", handleOnline);
            window.removeEventListener("offline", handleOffline);
        };
    }, [options]);

    return {
        isOnline,
    };
}
