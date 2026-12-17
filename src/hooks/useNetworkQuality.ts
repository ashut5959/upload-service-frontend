import { useEffect, useState } from "react";

export type NetworkQuality = {
    effectiveType?: "slow-2g" | "2g" | "3g" | "4g";
    downlink?: number;
    rtt?: number;
    saveData?: boolean;
    isCellular?: boolean; // slow link (2g/3g), whatever the medium
    // Network Information API `type` where the browser exposes it (mostly
    // Chrome on Android): "cellular", "wifi", "ethernet"… Undefined elsewhere.
    connectionType?: string;
};

export function useNetworkQuality(): NetworkQuality {
    const [quality, setQuality] = useState<NetworkQuality>({});

    useEffect(() => {
        type EffectiveConnectionType = "slow-2g" | "2g" | "3g" | "4g";
        type NavigatorWithConnection = Navigator & {
            connection?: { type?: string; effectiveType: EffectiveConnectionType; downlink: number; rtt: number; saveData: boolean; addEventListener: (event: string, handler: () => void) => void; removeEventListener: (event: string, handler: () => void) => void };
            mozConnection?: { effectiveType: EffectiveConnectionType; downlink: number; rtt: number; saveData: boolean; addEventListener: (event: string, handler: () => void) => void; removeEventListener: (event: string, handler: () => void) => void };
            webkitConnection?: { effectiveType: EffectiveConnectionType; downlink: number; rtt: number; saveData: boolean; addEventListener: (event: string, handler: () => void) => void; removeEventListener: (event: string, handler: () => void) => void };
        };
        const nav = navigator as NavigatorWithConnection;
        const conn = nav.connection || nav.mozConnection || nav.webkitConnection;

        if (!conn) return;

        const update = () =>
            setQuality({
                effectiveType: conn.effectiveType,
                downlink: conn.downlink,
                rtt: conn.rtt,
                saveData: conn.saveData,
                isCellular: ["slow-2g", "2g", "3g"].includes(conn.effectiveType),
                connectionType: (conn as { type?: string }).type,
            });

        update();
        conn.addEventListener("change", update);
        return () => conn.removeEventListener("change", update);
    }, []);

    return quality;
}
