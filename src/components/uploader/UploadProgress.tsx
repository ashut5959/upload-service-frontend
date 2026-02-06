export function UploadProgress({ value }: { value: number }) {
    return (
        <div className="h-2 rounded bg-muted overflow-hidden">
            <div
                className="h-full bg-primary transition-all"
                style={{ width: `${value}%` }}
            />
        </div>
    );
}
