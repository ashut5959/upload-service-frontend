export async function postJson<T = unknown>(
    url: string,
    body: unknown,
    headers: Record<string, string> = {}
): Promise<T> {
    // console.log("POST", url, body);
    const res = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify(body),
        credentials: "include",
    });
    if (!res.ok) {
        const text = await res.text();
        throw new Error(`HTTP ${res.status}: ${text}`);
    }
    return (await res.json()) as T;
}
