"use client";

import { useState } from "react";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Trash2, GripVertical, Clock, Flag, Calendar } from "lucide-react";
import type { ParsedTask } from "@/lib/types";

interface TaskTableProps {
    tasks: ParsedTask[];
    onTasksChange: (tasks: ParsedTask[]) => void;
}

const priorityColors: Record<number, string> = {
    1: "bg-slate-500",
    2: "bg-blue-500",
    3: "bg-yellow-500",
    4: "bg-orange-500",
    5: "bg-red-500",
};

const priorityLabels: Record<number, string> = {
    1: "Low",
    2: "Medium-Low",
    3: "Medium",
    4: "High",
    5: "Urgent",
};

export function TaskTable({ tasks, onTasksChange }: TaskTableProps) {
    const updateTask = (index: number, field: keyof ParsedTask, value: unknown) => {
        const newTasks = [...tasks];
        newTasks[index] = { ...newTasks[index], [field]: value };
        onTasksChange(newTasks);
    };

    const removeTask = (index: number) => {
        const newTasks = tasks.filter((_, i) => i !== index);
        onTasksChange(newTasks);
    };

    if (tasks.length === 0) {
        return (
            <div className="text-center py-8 sm:py-12 text-muted-foreground text-sm sm:text-base">
                No tasks yet. Add some tasks above to get started.
            </div>
        );
    }

    const MobileTaskCard = ({ task, index }: { task: ParsedTask; index: number }) => (
        <Card className="mb-3">
            <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                    <Input
                        value={task.title}
                        onChange={(e) => updateTask(index, "title", e.target.value)}
                        className="font-medium text-sm flex-1"
                    />
                    <Button
                        variant="ghost"
                        size="icon"
                        onClick={() => removeTask(index)}
                        className="text-destructive hover:text-destructive shrink-0 h-8 w-8"
                    >
                        <Trash2 className="h-4 w-4" />
                    </Button>
                </div>
                
                {task.notes && (
                    <p className="text-xs text-muted-foreground truncate">
                        {task.notes}
                    </p>
                )}

                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <label className="text-xs text-muted-foreground flex items-center gap-1">
                            <Flag className="h-3 w-3" /> Priority
                        </label>
                        <Select
                            value={String(task.priority)}
                            onValueChange={(v) => updateTask(index, "priority", parseInt(v))}
                        >
                            <SelectTrigger className="h-8 text-xs">
                                <SelectValue>
                                    <div className="flex items-center gap-1.5">
                                        <div className={`w-2 h-2 rounded-full ${priorityColors[task.priority]}`} />
                                        {priorityLabels[task.priority]}
                                    </div>
                                </SelectValue>
                            </SelectTrigger>
                            <SelectContent>
                                {[1, 2, 3, 4, 5].map((p) => (
                                    <SelectItem key={p} value={String(p)}>
                                        <div className="flex items-center gap-2">
                                            <div className={`w-2 h-2 rounded-full ${priorityColors[p]}`} />
                                            {priorityLabels[p]}
                                        </div>
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" /> Effort
                        </label>
                        <div className="flex items-center gap-1">
                            <Input
                                type="number"
                                value={task.effortMinutes || ""}
                                onChange={(e) => updateTask(index, "effortMinutes", e.target.value ? parseInt(e.target.value) : undefined)}
                                placeholder="mins"
                                className="h-8 text-xs"
                            />
                        </div>
                    </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                    <div className="space-y-1">
                        <label className="text-xs text-muted-foreground flex items-center gap-1">
                            <Calendar className="h-3 w-3" /> Deadline
                        </label>
                        <Input
                            type="datetime-local"
                            value={task.deadline ? new Date(task.deadline).toISOString().slice(0, 16) : ""}
                            onChange={(e) => updateTask(index, "deadline", e.target.value ? new Date(e.target.value).toISOString() : undefined)}
                            className="h-8 text-xs"
                        />
                    </div>

                    <div className="space-y-1">
                        <label className="text-xs text-muted-foreground">Preferred</label>
                        <Select
                            value={task.preferredTime || "anytime"}
                            onValueChange={(v) => updateTask(index, "preferredTime", v === "anytime" ? undefined : v)}
                        >
                            <SelectTrigger className="h-8 text-xs">
                                <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="anytime">Anytime</SelectItem>
                                <SelectItem value="morning">Morning</SelectItem>
                                <SelectItem value="afternoon">Afternoon</SelectItem>
                                <SelectItem value="evening">Evening</SelectItem>
                            </SelectContent>
                        </Select>
                    </div>
                </div>

                <div className="flex items-center gap-2 pt-1">
                    <input
                        type="checkbox"
                        checked={task.splittable}
                        onChange={(e) => updateTask(index, "splittable", e.target.checked)}
                        className="h-4 w-4 rounded border-gray-300"
                        id={`splittable-${index}`}
                    />
                    <label htmlFor={`splittable-${index}`} className="text-xs text-muted-foreground">
                        Can be split across days
                    </label>
                </div>
            </CardContent>
        </Card>
    );

    return (
        <>
            <div className="md:hidden">
                {tasks.map((task, index) => (
                    <MobileTaskCard key={task.id || index} task={task} index={index} />
                ))}
            </div>

            <div className="hidden md:block rounded-md border overflow-x-auto">
                <Table>
                <TableHeader>
                    <TableRow>
                        <TableHead className="w-[40px]"></TableHead>
                        <TableHead>Task</TableHead>
                        <TableHead className="w-[100px]">Priority</TableHead>
                        <TableHead className="w-[100px]">Effort</TableHead>
                        <TableHead className="w-[150px]">Deadline</TableHead>
                        <TableHead className="w-[120px]">Preferred Time</TableHead>
                        <TableHead className="w-[80px]">Splittable</TableHead>
                        <TableHead className="w-[50px]"></TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {tasks.map((task, index) => (
                        <TableRow key={task.id || index}>
                            <TableCell>
                                <GripVertical className="h-4 w-4 text-muted-foreground cursor-grab" />
                            </TableCell>
                            <TableCell>
                                <Input
                                    value={task.title}
                                    onChange={(e) => updateTask(index, "title", e.target.value)}
                                    className="font-medium"
                                />
                                {task.notes && (
                                    <p className="text-xs text-muted-foreground mt-1 truncate">
                                        {task.notes}
                                    </p>
                                )}
                            </TableCell>
                            <TableCell>
                                <Select
                                    value={String(task.priority)}
                                    onValueChange={(v) => updateTask(index, "priority", parseInt(v))}
                                >
                                    <SelectTrigger className="w-full">
                                        <SelectValue>
                                            <div className="flex items-center gap-2">
                                                <div
                                                    className={`w-2 h-2 rounded-full ${priorityColors[task.priority]}`}
                                                />
                                                {priorityLabels[task.priority]}
                                            </div>
                                        </SelectValue>
                                    </SelectTrigger>
                                    <SelectContent>
                                        {[1, 2, 3, 4, 5].map((p) => (
                                            <SelectItem key={p} value={String(p)}>
                                                <div className="flex items-center gap-2">
                                                    <div
                                                        className={`w-2 h-2 rounded-full ${priorityColors[p]}`}
                                                    />
                                                    {priorityLabels[p]}
                                                </div>
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </TableCell>
                            <TableCell>
                                <div className="flex items-center gap-1">
                                    <Input
                                        type="number"
                                        value={task.effortMinutes || ""}
                                        onChange={(e) =>
                                            updateTask(
                                                index,
                                                "effortMinutes",
                                                e.target.value ? parseInt(e.target.value) : undefined
                                            )
                                        }
                                        placeholder="mins"
                                        className="w-16"
                                    />
                                    <span className="text-xs text-muted-foreground">min</span>
                                </div>
                            </TableCell>
                            <TableCell>
                                <Input
                                    type="datetime-local"
                                    value={
                                        task.deadline
                                            ? new Date(task.deadline).toISOString().slice(0, 16)
                                            : ""
                                    }
                                    onChange={(e) =>
                                        updateTask(
                                            index,
                                            "deadline",
                                            e.target.value ? new Date(e.target.value).toISOString() : undefined
                                        )
                                    }
                                    className="w-full"
                                />
                            </TableCell>
                            <TableCell>
                                <Select
                                    value={task.preferredTime || "anytime"}
                                    onValueChange={(v) =>
                                        updateTask(index, "preferredTime", v === "anytime" ? undefined : v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="anytime">Anytime</SelectItem>
                                        <SelectItem value="morning">Morning</SelectItem>
                                        <SelectItem value="afternoon">Afternoon</SelectItem>
                                        <SelectItem value="evening">Evening</SelectItem>
                                    </SelectContent>
                                </Select>
                            </TableCell>
                            <TableCell>
                                <input
                                    type="checkbox"
                                    checked={task.splittable}
                                    onChange={(e) =>
                                        updateTask(index, "splittable", e.target.checked)
                                    }
                                    className="h-4 w-4 rounded border-gray-300"
                                />
                            </TableCell>
                            <TableCell>
                                <Button
                                    variant="ghost"
                                    size="icon"
                                    onClick={() => removeTask(index)}
                                    className="text-destructive hover:text-destructive"
                                >
                                    <Trash2 className="h-4 w-4" />
                                </Button>
                            </TableCell>
                        </TableRow>
                    ))}
                </TableBody>
            </Table>
            </div>
        </>
    );
}
