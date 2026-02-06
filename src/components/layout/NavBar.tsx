import { SidebarTrigger } from "@/components/ui/sidebar";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { ModeToggle } from "./Theam";

export default function Navbar() {
    return (
        <header className="flex items-center justify-between h-14 px-4 border-b bg-background">
            <SidebarTrigger />

            <h1 className="text-lg font-semibold">Dashboard</h1>

            <div className="flex items-center gap-2">
                <ModeToggle />

                <Avatar className="h-8 w-8">
                    <AvatarFallback>AP</AvatarFallback>
                </Avatar>
            </div>
        </header>
    );
}
