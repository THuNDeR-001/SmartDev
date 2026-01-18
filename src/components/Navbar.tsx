"use client";

import { useState } from "react";
import Link from "next/link";
import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from "@/components/ui/sheet";
import { Calendar, Settings, LogOut, User, Menu, X } from "lucide-react";

export function Navbar() {
    const { user, loading, signInWithGoogle, signOut } = useAuth();
    const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

    return (
        <nav className="sticky top-0 z-50 w-full border-b bg-background/95 backdrop-blur supports-[backdrop-filter]:bg-background/60">
            <div className="mx-auto max-w-7xl flex h-14 sm:h-16 items-center justify-between px-4 sm:px-6 lg:px-8">
                <div className="flex items-center gap-4 sm:gap-6">
                    <Link href="/" className="flex items-center gap-2 font-bold text-lg sm:text-xl">
                        <Calendar className="h-5 w-5 sm:h-6 sm:w-6 text-primary" />
                        <span className="hidden xs:inline sm:inline">SmartDay</span>
                        <span className="hidden sm:inline"> Planner</span>
                    </Link>

                    {user && (
                        <div className="hidden md:flex items-center gap-6">
                            <Link
                                href="/dashboard"
                                className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                            >
                                Dashboard
                            </Link>
                            <Link
                                href="/settings"
                                className="text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
                            >
                                Settings
                            </Link>
                        </div>
                    )}
                </div>

                <div className="flex items-center gap-2 sm:gap-4">
                    {loading ? (
                        <div className="h-9 w-9 sm:h-10 sm:w-10 animate-pulse rounded-full bg-muted" />
                    ) : user ? (
                        <>
                            <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
                                <SheetTrigger asChild className="md:hidden">
                                    <Button variant="ghost" size="icon" className="h-9 w-9">
                                        <Menu className="h-5 w-5" />
                                    </Button>
                                </SheetTrigger>
                                <SheetContent side="right" className="w-[280px] sm:w-[320px]">
                                    <SheetHeader>
                                        <SheetTitle className="flex items-center gap-2">
                                            <Calendar className="h-5 w-5 text-primary" />
                                            SmartDay Planner
                                        </SheetTitle>
                                    </SheetHeader>
                                    <div className="flex flex-col gap-4 mt-6">
                                        {user.user_metadata?.avatar_url && (
                                            <div className="flex items-center gap-3 p-3 bg-muted rounded-lg">
                                                <img
                                                    src={user.user_metadata.avatar_url}
                                                    alt={user.user_metadata?.full_name || "User"}
                                                    className="h-10 w-10 rounded-full"
                                                />
                                                <div className="flex flex-col">
                                                    <p className="font-medium text-sm">{user.user_metadata?.full_name}</p>
                                                    <p className="text-xs text-muted-foreground truncate max-w-[180px]">
                                                        {user.email}
                                                    </p>
                                                </div>
                                            </div>
                                        )}
                                        <Link
                                            href="/dashboard"
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-muted transition-colors"
                                        >
                                            <Calendar className="h-5 w-5" />
                                            Dashboard
                                        </Link>
                                        <Link
                                            href="/settings"
                                            onClick={() => setMobileMenuOpen(false)}
                                            className="flex items-center gap-3 px-3 py-2 rounded-md hover:bg-muted transition-colors"
                                        >
                                            <Settings className="h-5 w-5" />
                                            Settings
                                        </Link>
                                        <div className="border-t pt-4 mt-2">
                                            <Button
                                                variant="ghost"
                                                className="w-full justify-start text-destructive hover:text-destructive hover:bg-destructive/10"
                                                onClick={() => {
                                                    setMobileMenuOpen(false);
                                                    signOut();
                                                }}
                                            >
                                                <LogOut className="mr-3 h-5 w-5" />
                                                Sign out
                                            </Button>
                                        </div>
                                    </div>
                                </SheetContent>
                            </Sheet>

                            <DropdownMenu>
                                <DropdownMenuTrigger asChild>
                                    <Button variant="ghost" className="relative h-9 w-9 sm:h-10 sm:w-10 rounded-full p-0 ring-2 ring-primary/20 hover:ring-primary/40 transition-all">
                                        {user.user_metadata?.avatar_url ? (
                                            <img
                                                src={user.user_metadata.avatar_url}
                                                alt={user.user_metadata?.full_name || "User"}
                                                className="h-9 w-9 sm:h-10 sm:w-10 rounded-full object-cover"
                                            />
                                        ) : (
                                            <div className="h-9 w-9 sm:h-10 sm:w-10 rounded-full bg-primary/10 flex items-center justify-center">
                                                <User className="h-5 w-5 text-primary" />
                                            </div>
                                        )}
                                    </Button>
                                </DropdownMenuTrigger>
                                <DropdownMenuContent align="end" className="w-64">
                                    <div className="flex items-center gap-3 p-3">
                                        {user.user_metadata?.avatar_url && (
                                            <img
                                                src={user.user_metadata.avatar_url}
                                                alt={user.user_metadata?.full_name || "User"}
                                                className="h-10 w-10 rounded-full"
                                            />
                                        )}
                                        <div className="flex flex-col space-y-0.5 leading-none">
                                            {user.user_metadata?.full_name && (
                                                <p className="font-medium text-sm">{user.user_metadata.full_name}</p>
                                            )}
                                            {user.email && (
                                                <p className="text-xs text-muted-foreground truncate max-w-[180px]">
                                                    {user.email}
                                                </p>
                                            )}
                                        </div>
                                    </div>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem asChild>
                                        <Link href="/dashboard" className="cursor-pointer">
                                            <Calendar className="mr-2 h-4 w-4" />
                                            Dashboard
                                        </Link>
                                    </DropdownMenuItem>
                                    <DropdownMenuItem asChild>
                                        <Link href="/settings" className="cursor-pointer">
                                            <Settings className="mr-2 h-4 w-4" />
                                            Settings
                                        </Link>
                                    </DropdownMenuItem>
                                    <DropdownMenuSeparator />
                                    <DropdownMenuItem
                                        onClick={() => signOut()}
                                        className="cursor-pointer text-destructive focus:text-destructive"
                                    >
                                        <LogOut className="mr-2 h-4 w-4" />
                                        Sign out
                                    </DropdownMenuItem>
                                </DropdownMenuContent>
                            </DropdownMenu>
                        </>
                    ) : (
                        <Button onClick={() => signInWithGoogle()} variant="default" size="sm" className="text-xs sm:text-sm">
                            <span className="hidden sm:inline">Sign in with </span>Google
                        </Button>
                    )}
                </div>
            </div>
        </nav>
    );
}
