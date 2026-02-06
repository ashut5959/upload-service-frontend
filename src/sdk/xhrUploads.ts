export function uploadChunkWithXhr(url: string, blob: Blob, signal?: AbortSignal, onProgress?: (p: number) => void): Promise<{ etag?: string; status: number }> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let aborted = false;

        if (signal) {
            if (signal.aborted) {
                aborted = true;
                reject(new DOMException("Aborted", "AbortError"));
                return;
            }
            const onAbort = () => {
                aborted = true;
                xhr.abort();
                reject(new DOMException("Aborted", "AbortError"));
            };
            signal.addEventListener("abort", onAbort, { once: true });
            xhr.onreadystatechange = () => {
                if (xhr.readyState === 4) {
                    signal.removeEventListener("abort", onAbort);
                }
            };
        }

        xhr.open("PUT", url, true);
        xhr.setRequestHeader("Content-Type", "application/octet-stream");

        xhr.upload.onprogress = (ev) => {
            if (ev.lengthComputable && onProgress) {
                const p = Math.round((ev.loaded / ev.total) * 100);
                onProgress(p);
            }
        };

        xhr.onload = () => {
            if (aborted) return;
            // console.log(xhr.getResponseHeader("ETag"), xhr.getResponseHeader("etag"), xhr.getAllResponseHeaders())
            const etag = xhr.getResponseHeader("ETag") ?? xhr.getResponseHeader("etag") ?? undefined;
            resolve({ etag, status: xhr.status });
        };

        xhr.onerror = () => {
            reject(new Error("Network error during chunk upload"));
        };

        xhr.onabort = () => {
            reject(new DOMException("Aborted", "AbortError"));
        };

        xhr.send(blob);
    });
}
