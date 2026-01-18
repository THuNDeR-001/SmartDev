"use client";

import { useState, useEffect } from "react";
import { useAuth } from "@/components/AuthProvider";
import { useRouter } from "next/navigation";
import { addDays, endOfDay } from "date-fns";
import dynamic from "next/dynamic";

import { TaskInput } from "@/components/TaskInput";
import { TaskTable } from "@/components/TaskTable";
import { ClarificationFlow } from "@/components/ClarificationFlow";
import { ScheduleTimeline } from "@/components/ScheduleTimeline";
import { SettingsPanel } from "@/components/SettingsPanel";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
    Sheet,
    SheetContent,
    SheetHeader,
    SheetTitle,
    SheetTrigger,
} from "@/components/ui/sheet";
import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import {
    Calendar,
    Settings,
    Loader2,
    CalendarCheck,
    RefreshCw,
    AlertCircle,
    CheckCircle2,
} from "lucide-react";

const Aurora = dynamic(() => import("@/components/Aurora"), {
    ssr: false,
});

import type {
    ParsedTask,
    ClarifyingQuestion,
    ScheduleBlockInput,
} from "@/lib/types";

export default function DashboardPage() {
    const { user, loading } = useAuth();
    const router = useRouter();

    const [tasks, setTasks] = useState<ParsedTask[]>([]);
    const [questions, setQuestions] = useState<ClarifyingQuestion[]>([]);
    const [schedule, setSchedule] = useState<ScheduleBlockInput[]>([]);
    const [reasoning, setReasoning] = useState<string[]>([]);
    const [warnings, setWarnings] = useState<string[]>([]);

    const [isPlanning, setIsPlanning] = useState(false);
    const [isApplying, setIsApplying] = useState(false);
    const [isSyncing, setIsSyncing] = useState(false);

    const [showClarification, setShowClarification] = useState(false);
    const [successMessage, setSuccessMessage] = useState<string | null>(null);
    const [errorMessage, setErrorMessage] = useState<string | null>(null);
    const [requiresReauth, setRequiresReauth] = useState(false);

    const dateRange = {
        start: new Date(),
        end: endOfDay(addDays(new Date(), 7)),
    };

    useEffect(() => {
        if (!loading && !user) {
            router.push("/");
        }
    }, [loading, user, router]);

    useEffect(() => {
        if (successMessage) {
            const timer = setTimeout(() => setSuccessMessage(null), 5000);
            return () => clearTimeout(timer);
        }
    }, [successMessage]);

    useEffect(() => {
        if (errorMessage) {
            const timer = setTimeout(() => setErrorMessage(null), 8000);
            return () => clearTimeout(timer);
        }
    }, [errorMessage]);

    const handleTasksParsed = async (result: any) => {
        const parsedTasks = result.tasks as ParsedTask[];

        if (schedule.length > 0) {
            setTasks(prev => [...prev, ...parsedTasks]);
        } else {
            setTasks(parsedTasks);
            setSchedule([]);
            setReasoning([]);
        }

        if (parsedTasks.length > 0) {
            try {
                const response = await fetch("/api/tasks/clarify", {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ tasks: parsedTasks }),
                });

                if (response.ok) {
                    const data = await response.json();
                    if (data.questions?.length > 0) {
                        setQuestions(data.questions);
                        setShowClarification(true);
                    }
                }
            } catch (error) {
                console.error("Failed to get clarifying questions:", error);
            }
        }
    };

    const handleClarificationComplete = (updatedTasks: ParsedTask[]) => {
        setTasks(updatedTasks);
        setShowClarification(false);
        setQuestions([]);
    };

    const handlePlanSchedule = async () => {
        if (tasks.length === 0) return;

        setIsPlanning(true);
        setErrorMessage(null);
        setRequiresReauth(false);

        try {
            const scheduledTaskIds = new Set(
                schedule
                    .filter(b => b.blockType === "task")
                    .map(b => b.taskId)
            );
            const scheduledTaskTitles = new Set(
                schedule
                    .filter(b => b.blockType === "task")
                    .map(b => b.taskTitle)
            );

            const newTasks = tasks.filter(t =>
                !scheduledTaskIds.has(t.id) && !scheduledTaskTitles.has(t.title)
            );

            const tasksToSchedule = schedule.length > 0 && newTasks.length > 0
                ? newTasks
                : tasks;

            const response = await fetch("/api/schedule/plan", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    tasks: tasksToSchedule,
                    dateRange: {
                        start: dateRange.start.toISOString(),
                        end: dateRange.end.toISOString(),
                    },
                    existingBlocks: schedule.length > 0 && newTasks.length > 0 ? schedule : [],
                }),
            });

            if (!response.ok) {
                const error = await response.json();
                if (error.code === "CALENDAR_AUTH_REQUIRED" || error.requiresReauth) {
                    setErrorMessage(
                        error.error || "Your Google Calendar connection has expired. Please sign in again."
                    );
                    setRequiresReauth(true);
                    return;
                }
                throw new Error(error.error || "Failed to generate schedule");
            }

            const data = await response.json();
            setSchedule(data.schedule || []);
            setReasoning(data.reasoning || []);
            setWarnings(data.warnings || []);

            if (data.unscheduledTasks?.length > 0) {
                setWarnings((prev) => [
                    ...prev,
                    ...data.unscheduledTasks.map(
                        (t: { taskTitle: string; reason: string }) =>
                            `"${t.taskTitle}": ${t.reason}`
                    ),
                ]);
            }
        } catch (error) {
            setErrorMessage(
                error instanceof Error ? error.message : "Failed to generate schedule"
            );
        } finally {
            setIsPlanning(false);
        }
    };

    const handleApplyToCalendar = async () => {
        if (schedule.length === 0) return;

        setIsApplying(true);
        setErrorMessage(null);
        setRequiresReauth(false);

        try {
            const response = await fetch("/api/schedule/apply", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ schedule }),
            });

            if (!response.ok) {
                const error = await response.json();
                if (error.code === "CALENDAR_AUTH_REQUIRED" || error.requiresReauth) {
                    setErrorMessage(
                        error.error || "Your Google Calendar connection has expired. Please sign out and sign in again to reconnect."
                    );
                    setRequiresReauth(true);
                    return;
                }
                throw new Error(error.error || "Failed to apply schedule");
            }

            const data = await response.json();
            setSuccessMessage(
                `Successfully created ${data.createdEvents} events in Google Calendar!`
            );

            setTasks((prev) =>
                prev.map((task) => ({ ...task, status: "scheduled" as const }))
            );
        } catch (error) {
            setErrorMessage(
                error instanceof Error
                    ? error.message
                    : "Failed to apply schedule to calendar"
            );
        } finally {
            setIsApplying(false);
        }
    };

    const handleResync = async () => {
        setIsSyncing(true);
        setErrorMessage(null);

        try {
            const response = await fetch("/api/schedule/resync", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({
                    dateRange: {
                        start: dateRange.start.toISOString(),
                        end: dateRange.end.toISOString(),
                    },
                }),
            });

            if (!response.ok) {
                const error = await response.json();
                throw new Error(error.error || "Failed to resync");
            }

            const data = await response.json();
            if (data.newSchedule) {
                setSchedule(data.newSchedule);
            }
            if (data.reasoning) {
                setReasoning(data.reasoning);
            }
            if (data.changes?.length > 0) {
                setSuccessMessage(
                    `Rescheduled ${data.changes.length} tasks to avoid conflicts`
                );
            } else {
                setSuccessMessage("No conflicts detected. Schedule is up to date!");
            }
        } catch (error) {
            setErrorMessage(
                error instanceof Error ? error.message : "Failed to resync schedule"
            );
        } finally {
            setIsSyncing(false);
        }
    };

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
        <div className="relative min-h-screen -mx-4 sm:-mx-6 lg:-mx-8 -my-4 sm:-my-6 px-4 sm:px-6 lg:px-8 py-4 sm:py-6">
            {/* Aurora Background */}
            <div className="fixed inset-0 z-0">
                <Aurora
                    colorStops={["#3A29FF", "#a855f7", "#06b6d4"]}
                    blend={0.8}
                    amplitude={4.0}
                    speed={1.5}
                />
            </div>

            {/* Gradient Overlay */}
            <div className="fixed inset-0 z-0 bg-gradient-to-b from-background/70 via-background/60 to-background/50" />

            {/* Content */}
            <div className="relative z-10 space-y-4 sm:space-y-6">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                    <div>
                        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight bg-gradient-to-r from-primary via-purple-500 to-cyan-500 bg-clip-text text-transparent animate-gradient">
                            Dashboard
                        </h1>
                        <p className="text-sm sm:text-base text-muted-foreground">
                            Plan your tasks and sync with Google Calendar
                        </p>
                    </div>
                    <Sheet>
                        <SheetTrigger asChild>
                            <Button variant="outline" size="icon" className="self-start sm:self-auto backdrop-blur-2xl bg-white/5 hover:bg-primary/10 hover:border-primary/50 transition-all duration-300 border-white/20">
                                <Settings className="h-5 w-5" />
                            </Button>
                        </SheetTrigger>
                        <SheetContent className="w-full sm:max-w-md">
                            <SheetHeader>
                                <SheetTitle>Settings</SheetTitle>
                            </SheetHeader>
                            <div className="mt-6">
                                <SettingsPanel />
                            </div>
                        </SheetContent>
                    </Sheet>
                </div>

                {successMessage && (
                    <Alert className="border-green-500/30 bg-green-900/10 backdrop-blur-2xl shadow-xl shadow-green-500/20 border">
                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                        <AlertTitle>Success</AlertTitle>
                        <AlertDescription>{successMessage}</AlertDescription>
                    </Alert>
                )}

                {errorMessage && (
                    <Alert variant="destructive" className="backdrop-blur-2xl bg-red-950/10 border">
                        <AlertCircle className="h-4 w-4" />
                        <AlertTitle>Error</AlertTitle>
                        <AlertDescription className="flex flex-col sm:flex-row sm:items-center gap-2">
                            <span>{errorMessage}</span>
                            {requiresReauth && (
                                <Button
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        window.location.href = "/api/auth/reauth";
                                    }}
                                    className="shrink-0"
                                >
                                    Sign In Again
                                </Button>
                            )}
                        </AlertDescription>
                    </Alert>
                )}

                {warnings.length > 0 && (
                    <Alert className="border-yellow-500/30 bg-yellow-900/10 backdrop-blur-2xl shadow-xl shadow-yellow-500/20 border">
                        <AlertCircle className="h-4 w-4 text-yellow-500" />
                        <AlertTitle>Warnings</AlertTitle>
                        <AlertDescription>
                            <ul className="list-disc list-inside">
                                {warnings.map((w, i) => (
                                    <li key={i}>{w}</li>
                                ))}
                            </ul>
                        </AlertDescription>
                    </Alert>
                )}

                { }
                {showClarification && questions.length > 0 && (
                    <ClarificationFlow
                        questions={questions}
                        tasks={tasks}
                        onComplete={handleClarificationComplete}
                        onSkip={() => setShowClarification(false)}
                    />
                )}

                { }
                <div className="grid gap-4 sm:gap-6 lg:grid-cols-[1fr,380px] xl:grid-cols-[1fr,420px]">
                    { }
                    <div className="space-y-4 sm:space-y-6 order-1 lg:order-1">
                        <TaskInput onParsed={handleTasksParsed} />

                        {tasks.length > 0 && (
                            <Card className="backdrop-blur-2xl bg-white/5 border-white/10 shadow-2xl hover:shadow-2xl hover:shadow-primary/20 transition-all duration-300 group">
                                <CardHeader className="pb-3 px-4 sm:px-6">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                        <CardTitle className="text-base sm:text-lg">
                                            Tasks ({tasks.length})
                                        </CardTitle>
                                        <div className="flex gap-2">
                                            {(tasks.length > 0 || schedule.length > 0) && (
                                                <Button
                                                    onClick={() => {
                                                        setTasks([]);
                                                        setSchedule([]);
                                                        setReasoning([]);
                                                        setWarnings([]);
                                                    }}
                                                    variant="outline"
                                                    size="sm"
                                                    className="flex-1 sm:flex-none"
                                                >
                                                    Clear All
                                                </Button>
                                            )}
                                            <Button
                                                onClick={handlePlanSchedule}
                                                disabled={isPlanning || tasks.length === 0}
                                                size="sm"
                                                className="flex-1 sm:flex-none bg-gradient-to-r from-primary to-purple-600 hover:from-primary/90 hover:to-purple-600/90 shadow-lg shadow-primary/25 transition-all duration-300"
                                            >
                                                {isPlanning ? (
                                                    <>
                                                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                        <span className="hidden sm:inline">Planning...</span>
                                                        <span className="sm:hidden">Plan...</span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <Calendar className="mr-2 h-4 w-4" />
                                                        <span className="hidden sm:inline">Plan Schedule</span>
                                                        <span className="sm:hidden">Plan</span>
                                                    </>
                                                )}
                                            </Button>
                                        </div>
                                    </div>
                                </CardHeader>
                                <CardContent className="px-4 sm:px-6">
                                    <TaskTable tasks={tasks} onTasksChange={setTasks} />
                                </CardContent>
                            </Card>
                        )}
                    </div>

                    { }
                    <div className="space-y-4 order-2 lg:order-2">
                        <Card className="lg:sticky lg:top-20 backdrop-blur-2xl bg-white/5 border-white/10 shadow-2xl hover:shadow-2xl hover:shadow-purple-500/20 transition-all duration-300">
                            <CardHeader className="pb-3 px-4 sm:px-6">
                                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                    <CardTitle className="text-base sm:text-lg flex items-center gap-2">
                                        <Calendar className="h-4 w-4 sm:h-5 sm:w-5" />
                                        Schedule Preview
                                    </CardTitle>
                                    <div className="flex gap-2">
                                        <Button
                                            variant="outline"
                                            size="sm"
                                            onClick={handleResync}
                                            disabled={isSyncing}
                                            className="hover:bg-purple-500/10 hover:border-purple-500/50 transition-all duration-300"
                                        >
                                            {isSyncing ? (
                                                <Loader2 className="h-4 w-4 animate-spin" />
                                            ) : (
                                                <RefreshCw className="h-4 w-4" />
                                            )}
                                        </Button>
                                        <Button
                                            size="sm"
                                            onClick={handleApplyToCalendar}
                                            disabled={isApplying || schedule.length === 0}
                                            className="flex-1 sm:flex-none bg-gradient-to-r from-purple-600 to-cyan-500 hover:from-purple-600/90 hover:to-cyan-500/90 shadow-lg shadow-purple-500/25 transition-all duration-300"
                                        >
                                            {isApplying ? (
                                                <>
                                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                    <span className="hidden sm:inline">Applying...</span>
                                                </>
                                            ) : (
                                                <>
                                                    <CalendarCheck className="mr-2 h-4 w-4" />
                                                    <span className="hidden sm:inline">Apply to Calendar</span>
                                                    <span className="sm:hidden">Apply</span>
                                                </>
                                            )}
                                        </Button>
                                    </div>
                                </div>
                            </CardHeader>
                            <CardContent className="px-4 sm:px-6 max-h-[50vh] lg:max-h-[calc(100vh-280px)] overflow-y-auto">
                                <ScheduleTimeline
                                    blocks={schedule}
                                    dateRange={dateRange}
                                    reasoning={reasoning}
                                />
                            </CardContent>
                        </Card>
                    </div>
                </div>
            </div>
        </div>
    );
}
