import { Link, useNavigate } from "@tanstack/react-router";
import { LogOut } from "lucide-react";
import { SidebarTrigger } from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { logout, useAuth } from "@/auth/session";
import { ModeToggle } from "./Theam";

const initials = (name: string) =>
    name
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((w) => w[0]!.toUpperCase())
        .join("") || "?";

export default function Navbar() {
    const auth = useAuth();
    const navigate = useNavigate();

    return (
        <header className="flex items-center justify-between h-14 px-4 border-b bg-background">
            <SidebarTrigger />

            <h1 className="text-lg font-semibold">Dashboard</h1>

            <div className="flex items-center gap-2">
                <ModeToggle />

                {auth.user ? (
                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <button type="button" className="rounded-full" aria-label="Account menu">
                                <Avatar className="h-8 w-8">
                                    <AvatarFallback>{initials(auth.user.displayName)}</AvatarFallback>
                                </Avatar>
                            </button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end" className="w-56">
                            <DropdownMenuLabel className="font-normal">
                                <div className="truncate text-sm font-medium">{auth.user.displayName}</div>
                                <div className="truncate text-xs text-muted-foreground">{auth.user.email}</div>
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onSelect={async () => {
                                    await logout();
                                    void navigate({ to: "/login" });
                                }}
                            >
                                <LogOut className="h-4 w-4" />
                                Sign out
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                ) : (
                    <Button asChild size="sm">
                        <Link to="/login">Sign in</Link>
                    </Button>
                )}
            </div>
        </header>
    );
}
