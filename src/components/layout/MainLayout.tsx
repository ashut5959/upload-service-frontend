import { Outlet } from "@tanstack/react-router";
import Navbar from "./NavBar";
import { AppSidebar } from "./SideBar";
import { SidebarProvider } from "@/components/ui/sidebar";
import VerifyEmailBanner from "@/components/auth/VerifyEmailBanner";

export default function MainLayout() {
    return (
        <SidebarProvider>
            <div className="flex min-h-screen w-full">
                <AppSidebar />

                <div className="flex flex-col flex-1">
                    <Navbar />
                    <VerifyEmailBanner />
                    <main className="p-6">
                        <Outlet />
                    </main>
                </div>
            </div>
        </SidebarProvider>
    );
}
