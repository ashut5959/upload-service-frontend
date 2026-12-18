import {
    Sidebar,
    SidebarContent,
    SidebarGroup,
    SidebarGroupContent,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
} from "@/components/ui/sidebar";
import { Link } from "@tanstack/react-router";
import { Home, Upload, Settings, Activity, PlaySquare, Clapperboard } from "lucide-react";

const items = [
    { title: "Home", icon: Home, href: "/" },
    { title: "Videos", icon: PlaySquare, href: "/videos" },
    { title: "My videos", icon: Clapperboard, href: "/my-videos" },
    { title: "Upload", icon: Upload, href: "/upload" },
    { title: "Monitoring", icon: Activity, href: "/monitoring" },
    { title: "Settings", icon: Settings, href: "/settings" },
];

export function AppSidebar() {
    return (
        <Sidebar>
            <SidebarContent>
                <SidebarGroup>
                    <SidebarGroupLabel>Navigation</SidebarGroupLabel>
                    <SidebarGroupContent>
                        <SidebarMenu>
                            {items.map((item) => (
                                <SidebarMenuItem key={item.href}>
                                    <SidebarMenuButton asChild>
                                        <Link
                                            to={item.href}
                                            className="flex items-center gap-2 text-muted-foreground hover:text-foreground"
                                            activeProps={{
                                                className: "text-primary font-semibold",
                                            }}
                                        >
                                            <item.icon className="h-4 w-4" />
                                            {item.title}
                                        </Link>

                                    </SidebarMenuButton>
                                </SidebarMenuItem>
                            ))}
                        </SidebarMenu>
                    </SidebarGroupContent>
                </SidebarGroup>
            </SidebarContent>
        </Sidebar>
    );
}
