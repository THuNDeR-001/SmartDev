"use client";

import { useAuth } from "@/components/AuthProvider";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { SettingsPanel } from "@/components/SettingsPanel";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2 } from "lucide-react";

export default function SettingsPage() {
    const { user, loading } = useAuth();
    const router = useRouter();

    useEffect(() => {
        if (!loading && !user) {
            router.push("/");
        }
    }, [loading, user, router]);

    if (loading) {
        return (
            <div className="flex items-center justify-center min-h-[60vh]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
            </div>
        );
    }

    if (!user) {
        return null;
    }

    return (
        <div className="max-w-2xl mx-auto space-y-4 sm:space-y-6">
            <div>
                <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">Settings</h1>
                <p className="text-sm sm:text-base text-muted-foreground">
                    Customize your scheduling preferences
                </p>
            </div>

            <SettingsPanel />

            <Card>
                <CardHeader className="px-4 sm:px-6">
                    <CardTitle className="text-base sm:text-lg">Account</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4 px-4 sm:px-6">
                    <div className="flex items-center gap-3 sm:gap-4">
                        {user.user_metadata?.avatar_url && (
                            <img
                                src={user.user_metadata.avatar_url}
                                alt={user.user_metadata?.full_name || "User"}
                                className="h-12 w-12 sm:h-16 sm:w-16 rounded-full"
                            />
                        )}
                        <div className="min-w-0">
                            <p className="font-medium text-sm sm:text-base truncate">{user.user_metadata?.full_name}</p>
                            <p className="text-xs sm:text-sm text-muted-foreground truncate">
                                {user.email}
                            </p>
                        </div>
                    </div>
                    <div className="pt-4 border-t">
                        <p className="text-xs sm:text-sm text-muted-foreground">
                            Connected with Google Calendar. Your events sync automatically.
                        </p>
                    </div>
                </CardContent>
            </Card>
        </div>
    );
}
