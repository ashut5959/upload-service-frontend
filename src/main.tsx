import React from "react";
import ReactDOM from "react-dom/client";
import { QueryClientProvider } from "@tanstack/react-query";
import { queryClient } from "@/utils/queryClient";;
import { RouterProvider } from "@tanstack/react-router";
import { router } from "@/router";
import { Toaster } from "@/components/ui/sonner"
import "./index.css";
import { ThemeProvider } from "@/components/context/theamProvider";
import { bootstrapAuth, onUserChange } from "@/auth/session";

// Restore the session from the refresh cookie, and drop cached server data
// (settings, uploads...) whenever the signed-in user changes.
bootstrapAuth();
onUserChange(() => queryClient.clear());

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <RouterProvider router={router} />
        <Toaster duration={4000} />
      </ThemeProvider>
    </QueryClientProvider>
  </React.StrictMode>
);
