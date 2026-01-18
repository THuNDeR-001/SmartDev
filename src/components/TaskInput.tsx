"use client";

import { useState } from "react";
import { Textarea } from "@/components/ui/textarea";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Loader2, Sparkles } from "lucide-react";

interface TaskInputProps {
    onParsed: (result: {
        tasks: Array<{
            id?: string;
            title: string;
            notes?: string;
            priority: number;
            deadline?: string;
            effortMinutes?: number;
            splittable: boolean;
            preferredTime?: string;
            dependsOn?: string[];
            status: string;
        }>;
        missingFields: unknown[];
    }) => void;
    isLoading?: boolean;
}

export function TaskInput({ onParsed, isLoading = false }: TaskInputProps) {
    const [rawText, setRawText] = useState("");
    const [parsing, setParsing] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const handleParse = async () => {
        if (!rawText.trim()) return;

        setParsing(true);
        setError(null);

        try {
            const response = await fetch("/api/tasks/parse", {
                method: "POST",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ rawText }),
            });

            if (!response.ok) {
                const errorData = await response.json();

                if (response.status === 429 || errorData.code === "QUOTA_EXCEEDED") {
                    throw new Error("AI service is busy. Please wait a moment and try again.");
                }

                throw new Error(errorData.error || "Failed to parse tasks");
            }

            const result = await response.json();
            onParsed(result);
            setRawText("");
        } catch (err) {
            setError(err instanceof Error ? err.message : "Failed to parse tasks");
        } finally {
            setParsing(false);
        }
    };

    const exampleTasks = `Finish quarterly report by Friday 5pm - about 3 hours of work, high priority
Call mom - 15 mins, prefer afternoon
Review pull requests - after standup meeting, 1 hour
Prepare presentation slides for Monday - can be split across days, 2 hours`;

    return (
        <Card className="border border-dashed border-white/20 hover:border-primary/50 transition-colors backdrop-blur-2xl bg-white/5 shadow-2xl">
            <CardHeader className="pb-2 sm:pb-4 px-4 sm:px-6">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Sparkles className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                    Add Tasks
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-3 sm:space-y-4 px-4 sm:px-6">
                <Textarea
                    placeholder={`Enter your tasks in natural language...\n\nExample:\n${exampleTasks}`}
                    value={rawText}
                    onChange={(e) => setRawText(e.target.value)}
                    className="min-h-[140px] sm:min-h-[180px] resize-none bg-background text-sm sm:text-base"
                    disabled={parsing || isLoading}
                />

                {error && (
                    <div className="text-xs sm:text-sm text-destructive bg-destructive/10 p-2 sm:p-3 rounded-md">
                        {error}
                    </div>
                )}

                <div className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-2 sm:gap-0">
                    <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => setRawText(exampleTasks)}
                        disabled={parsing}
                        className="text-xs sm:text-sm order-2 sm:order-1"
                    >
                        Load Example
                    </Button>
                    <Button
                        onClick={handleParse}
                        disabled={!rawText.trim() || parsing || isLoading}
                        className="min-w-[120px] sm:min-w-[140px] order-1 sm:order-2"
                        size="sm"
                    >
                        {parsing ? (
                            <>
                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                Parsing...
                            </>
                        ) : (
                            <>
                                <Sparkles className="mr-2 h-4 w-4" />
                                Parse Tasks
                            </>
                        )}
                    </Button>
                </div>
            </CardContent>
        </Card>
    );
}
