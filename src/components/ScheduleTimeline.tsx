"use client";

import {
    Card,
    CardContent,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import { format, isSameDay, addDays, startOfDay } from "date-fns";
import { Clock, Coffee, Pause, CheckCircle2 } from "lucide-react";
import type { ScheduleBlockInput } from "@/lib/types";

interface ScheduleTimelineProps {
    blocks: ScheduleBlockInput[];
    dateRange: { start: Date; end: Date };
    reasoning?: string[];
}

const priorityColors: Record<number, string> = {
    1: "bg-slate-100 border-slate-300 text-slate-700",
    2: "bg-blue-100 border-blue-300 text-blue-700",
    3: "bg-yellow-100 border-yellow-300 text-yellow-700",
    4: "bg-orange-100 border-orange-300 text-orange-700",
    5: "bg-red-100 border-red-300 text-red-700",
};

const blockTypeIcons: Record<string, React.ReactNode> = {
    task: <CheckCircle2 className="h-4 w-4" />,
    break: <Coffee className="h-4 w-4" />,
    buffer: <Pause className="h-4 w-4" />,
};

const blockTypeColors: Record<string, string> = {
    task: "bg-primary/10 border-primary/30 text-primary",
    break: "bg-green-100 border-green-300 text-green-700",
    buffer: "bg-gray-100 border-gray-300 text-gray-500",
};

export function ScheduleTimeline({
    blocks,
    dateRange,
    reasoning,
}: ScheduleTimelineProps) {
    const blocksByDay = new Map<string, ScheduleBlockInput[]>();

    let currentDay = startOfDay(dateRange.start);
    const endDay = dateRange.end;

    while (currentDay <= endDay) {
        const dateKey = format(currentDay, "yyyy-MM-dd");
        blocksByDay.set(dateKey, []);
        currentDay = addDays(currentDay, 1);
    }

    for (const block of blocks) {
        const blockDate = new Date(block.start);
        const dateKey = format(blockDate, "yyyy-MM-dd");
        const dayBlocks = blocksByDay.get(dateKey) || [];
        dayBlocks.push(block);
        blocksByDay.set(dateKey, dayBlocks);
    }

    if (blocks.length === 0) {
        return (
            <Card>
                <CardContent className="py-8 sm:py-12 text-center text-muted-foreground text-sm sm:text-base">
                    No schedule generated yet. Add tasks and click &quot;Plan Schedule&quot; to get started.
                </CardContent>
            </Card>
        );
    }

    return (
        <div className="space-y-3 sm:space-y-4">
            {reasoning && reasoning.length > 0 && (
                <Card className="bg-muted/50">
                    <CardHeader className="py-2 sm:py-3 px-3 sm:px-4">
                        <CardTitle className="text-xs sm:text-sm font-medium">
                            Scheduling Reasoning
                        </CardTitle>
                    </CardHeader>
                    <CardContent className="pt-0 px-3 sm:px-4 pb-3">
                        <ul className="text-xs sm:text-sm space-y-1">
                            {reasoning.slice(0, 5).map((reason, i) => (
                                <li key={i} className="flex items-start gap-1.5 sm:gap-2">
                                    <span className="text-primary">•</span>
                                    <span className="text-muted-foreground">{reason}</span>
                                </li>
                            ))}
                            {reasoning.length > 5 && (
                                <li className="text-muted-foreground/60 text-xs">
                                    +{reasoning.length - 5} more...
                                </li>
                            )}
                        </ul>
                    </CardContent>
                </Card>
            )}

            <ScrollArea className="pr-2 sm:pr-4">
                <div className="space-y-4 sm:space-y-6">
                    {Array.from(blocksByDay.entries()).map(([dateKey, dayBlocks]) => {
                        const date = new Date(dateKey);
                        const isToday = isSameDay(date, new Date());

                        return (
                            <div key={dateKey}>
                                <div className="flex items-center gap-2 mb-2 sm:mb-3">
                                    <h3 className="font-semibold text-sm sm:text-base">
                                        {format(date, "EEE, MMM d")}
                                    </h3>
                                    {isToday && (
                                        <Badge variant="secondary" className="text-xs">
                                            Today
                                        </Badge>
                                    )}
                                </div>

                                {dayBlocks.length === 0 ? (
                                    <div className="text-xs sm:text-sm text-muted-foreground pl-3 sm:pl-4 py-2 border-l-2 border-dashed border-muted">
                                        No tasks scheduled
                                    </div>
                                ) : (
                                    <div className="space-y-2 pl-3 sm:pl-4 border-l-2 border-primary/30">
                                        {dayBlocks
                                            .sort(
                                                (a, b) =>
                                                    new Date(a.start).getTime() - new Date(b.start).getTime()
                                            )
                                            .map((block, i) => {
                                                const start = new Date(block.start);
                                                const end = new Date(block.end);
                                                const durationMins = Math.round(
                                                    (end.getTime() - start.getTime()) / 60000
                                                );

                                                return (
                                                    <div
                                                        key={`${block.taskId}-${i}`}
                                                        className={`relative p-2 sm:p-3 rounded-lg border-l-4 ${blockTypeColors[block.blockType] || blockTypeColors.task
                                                            }`}
                                                    >
                                                        <div className="flex items-start justify-between gap-2">
                                                            <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                                                                {blockTypeIcons[block.blockType]}
                                                                <span className="font-medium text-sm sm:text-base truncate">
                                                                    {block.taskTitle}
                                                                </span>
                                                            </div>
                                                            <Badge variant="outline" className="text-xs shrink-0">
                                                                {durationMins}m
                                                            </Badge>
                                                        </div>
                                                        <div className="flex items-center gap-1 mt-1 text-xs sm:text-sm text-muted-foreground">
                                                            <Clock className="h-3 w-3" />
                                                            <span>
                                                                {format(start, "h:mm a")} – {format(end, "h:mm a")}
                                                            </span>
                                                        </div>
                                                        {block.reason && block.blockType === "task" && (
                                                            <p className="text-xs text-muted-foreground mt-1 sm:mt-2 italic line-clamp-2">
                                                                {block.reason}
                                                            </p>
                                                        )}
                                                    </div>
                                                );
                                            })}
                                    </div>
                                )}
                            </div>
                        );
                    })}
                </div>
            </ScrollArea>
        </div>
    );
}
