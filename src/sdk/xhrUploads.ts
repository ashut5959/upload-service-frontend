export function uploadChunkWithXhr(
    url: string,
    blob: Blob,
    signal?: AbortSignal,
    onProgress?: (p: number) => void
): Promise<{ etag: string; status: number }> {
    return new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        let aborted = false;

        if (signal) {
            if (signal.aborted) {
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
                onProgress(Math.round((ev.loaded / ev.total) * 100));
            }
        };

        xhr.onload = () => {
            if (aborted) return;

            if (xhr.status < 200 || xhr.status >= 300) {
                reject(new Error(`Chunk upload failed with HTTP ${xhr.status}: ${xhr.responseText.slice(0, 200)}`));
                return;
            }

            const etag = xhr.getResponseHeader("ETag");
            if (!etag) {
                // S3 only exposes ETag to the browser when the bucket CORS config lists it in ExposeHeaders.
                reject(new Error("Chunk upload succeeded but no ETag header was readable (check bucket CORS ExposeHeaders)"));
                return;
            }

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
