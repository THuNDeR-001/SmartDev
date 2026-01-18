import {
    differenceInMinutes,
    isAfter,
    isBefore,
    addMinutes,
    format,
} from "date-fns";
import type {
    ScheduleBlockInput,
    CalendarEvent,
    ReschedulingChange,
    UserPreferences,
    ParsedTask,
} from "./types";
import { generateSchedule } from "./scheduler";

function ensureDate(d: Date | string): Date {
    return typeof d === "string" ? new Date(d) : d;
}

interface ReschedulingResult {
    changes: ReschedulingChange[];
    newSchedule: ScheduleBlockInput[];
    reasoning: string[];
}

export function rescheduleWithPriorityPreemption(
    currentBlocks: ScheduleBlockInput[],
    newTasks: ParsedTask[],
    existingTasks: ParsedTask[],
    calendarEvents: CalendarEvent[],
    preferences: UserPreferences,
    dateRange: { start: Date; end: Date }
): ReschedulingResult {
    const changes: ReschedulingChange[] = [];
    const reasoning: string[] = [];
    
    console.log("=== PREEMPTION DEBUG ===");
    console.log("Current blocks:", currentBlocks.length);
    console.log("New tasks:", newTasks.map(t => ({ title: t.title, priority: t.priority, fixedStart: t.fixedStart, fixedEnd: t.fixedEnd })));
    console.log("Date range:", dateRange);

    const existingTaskPriorityMap = new Map<string, number>();
    for (const task of existingTasks) {
        existingTaskPriorityMap.set(task.id || task.title, task.priority || 3);
        existingTaskPriorityMap.set(task.title, task.priority || 3);
    }
    
    for (const block of currentBlocks) {
        if (block.priority) {
            existingTaskPriorityMap.set(block.taskId, block.priority);
            existingTaskPriorityMap.set(block.taskTitle, block.priority);
        }
    }

    const lockedBlocks = currentBlocks.filter(block => block.locked);
    const movableBlocks = currentBlocks.filter(block => !block.locked && block.blockType === "task");
    
    console.log("Movable blocks:", movableBlocks.map(b => ({ title: b.taskTitle, start: b.start, end: b.end, priority: b.priority })));

    const fixedTimeTasks = newTasks.filter(t => t.fixedStart && t.fixedEnd);
    const flexibleNewTasks = newTasks.filter(t => !t.fixedStart || !t.fixedEnd);
    
    console.log("Fixed-time tasks:", fixedTimeTasks.map(t => ({ title: t.title, fixedStart: t.fixedStart, fixedEnd: t.fixedEnd })));

    const preemptedByFixed: ScheduleBlockInput[] = [];
    const survivingBlocks: ScheduleBlockInput[] = [];
    
    for (const block of movableBlocks) {
        const blockStart = ensureDate(block.start);
        const blockEnd = ensureDate(block.end);

        const conflictingFixedTask = fixedTimeTasks.find(task => {
            const taskStart = new Date(task.fixedStart!);
            const taskEnd = new Date(task.fixedEnd!);
            const overlaps = isOverlapping(blockStart, blockEnd, taskStart, taskEnd);
            console.log(`Checking overlap: block "${block.taskTitle}" (${blockStart.toISOString()} - ${blockEnd.toISOString()}) vs fixed task "${task.title}" (${taskStart.toISOString()} - ${taskEnd.toISOString()}) => ${overlaps}`);
            return overlaps;
        });
        
        if (conflictingFixedTask) {
            console.log(`PREEMPTING: "${block.taskTitle}" by "${conflictingFixedTask.title}"`);
            preemptedByFixed.push(block);
            changes.push({
                type: "moved",
                taskTitle: block.taskTitle,
                previousStart: blockStart,
                previousEnd: blockEnd,
                reason: `Preempted by fixed-time task "${conflictingFixedTask.title}"`,
            });
            reasoning.push(`"${block.taskTitle}" preempted by fixed-time task "${conflictingFixedTask.title}"`);
        } else {
            survivingBlocks.push(block);
        }
    }

    const sortedNewTasks = [...flexibleNewTasks].sort((a, b) => (b.priority || 3) - (a.priority || 3));
    
    const preemptedByPriority: ScheduleBlockInput[] = [];
    let remainingSurvivingBlocks = [...survivingBlocks];

    for (const newTask of sortedNewTasks) {
        const newTaskPriority = newTask.priority || 3;

        const preemptCandidate = remainingSurvivingBlocks.find(block => {
            const blockPriority = block.priority || 
                                  existingTaskPriorityMap.get(block.taskId) || 
                                  existingTaskPriorityMap.get(block.taskTitle) || 3;
            
            return newTaskPriority > blockPriority;
        });
        
        if (preemptCandidate) {
            const blockPriority = preemptCandidate.priority || 
                                  existingTaskPriorityMap.get(preemptCandidate.taskId) || 
                                  existingTaskPriorityMap.get(preemptCandidate.taskTitle) || 3;
            
            console.log(`PRIORITY PREEMPTION: "${preemptCandidate.taskTitle}" (priority ${blockPriority}) preempted by "${newTask.title}" (priority ${newTaskPriority})`);
            
            preemptedByPriority.push(preemptCandidate);
            remainingSurvivingBlocks = remainingSurvivingBlocks.filter(b => b !== preemptCandidate);
            
            changes.push({
                type: "moved",
                taskTitle: preemptCandidate.taskTitle,
                previousStart: ensureDate(preemptCandidate.start),
                previousEnd: ensureDate(preemptCandidate.end),
                reason: `Preempted by higher-priority task "${newTask.title}" (priority ${newTaskPriority} vs ${blockPriority})`,
            });
            reasoning.push(`"${preemptCandidate.taskTitle}" (priority ${blockPriority}) preempted by "${newTask.title}" (priority ${newTaskPriority})`);
        }
    }

    const allPreemptedBlocks = [...preemptedByFixed, ...preemptedByPriority];

    const preemptedTaskTitles = new Set(allPreemptedBlocks.map(b => b.taskTitle));
    const preemptedTasks = existingTasks.filter(t => 
        preemptedTaskTitles.has(t.title) || preemptedTaskTitles.has(t.id || "")
    );

    const allTasksToSchedule = [...newTasks, ...preemptedTasks];

    const blockingEvents: CalendarEvent[] = [
        ...calendarEvents,
        ...lockedBlocks.map(block => ({
            id: block.taskId,
            summary: block.taskTitle,
            start: ensureDate(block.start),
            end: ensureDate(block.end),
        })),
        ...remainingSurvivingBlocks.map(block => ({
            id: block.taskId,
            summary: block.taskTitle,
            start: ensureDate(block.start),
            end: ensureDate(block.end),
        })),
    ];

    const scheduleResult = generateSchedule(
        allTasksToSchedule,
        blockingEvents,
        preferences,
        dateRange
    );

    for (const change of changes) {
        if (change.type === "moved") {
            const newBlock = scheduleResult.blocks.find(
                b => b.taskTitle === change.taskTitle || b.taskTitle.startsWith(change.taskTitle)
            );
            if (newBlock) {
                change.newStart = ensureDate(newBlock.start);
                change.newEnd = ensureDate(newBlock.end);
            }
        }
    }

    for (const newTask of newTasks) {
        const scheduledBlock = scheduleResult.blocks.find(
            b => b.taskTitle === newTask.title || b.taskTitle.startsWith(newTask.title)
        );
        if (scheduledBlock) {
            changes.push({
                type: "created",
                taskTitle: newTask.title,
                newStart: ensureDate(scheduledBlock.start),
                newEnd: ensureDate(scheduledBlock.end),
                reason: newTask.fixedStart ? "Fixed-time task" : `Priority ${newTask.priority || 3} task scheduled`,
            });
        }
    }

    const finalSchedule: ScheduleBlockInput[] = [
        ...lockedBlocks,
        ...remainingSurvivingBlocks,
        ...scheduleResult.blocks,
    ].sort((a, b) => ensureDate(a.start).getTime() - ensureDate(b.start).getTime());
    
    reasoning.push(...scheduleResult.reasoning);
    if (allPreemptedBlocks.length > 0) {
        reasoning.push(`Preempted and rescheduled ${allPreemptedBlocks.length} lower-priority tasks`);
    }
    
    return {
        changes,
        newSchedule: finalSchedule,
        reasoning,
    };
}

export function rescheduleWithMinimalChanges(
    currentBlocks: ScheduleBlockInput[],
    newCalendarEvents: CalendarEvent[],
    tasks: ParsedTask[],
    preferences: UserPreferences,
    dateRange: { start: Date; end: Date }
): ReschedulingResult {
    const changes: ReschedulingChange[] = [];
    const reasoning: string[] = [];

    const lockedBlocks = currentBlocks.filter((block) => block.locked);
    const unlockableBlocks = currentBlocks.filter((block) => !block.locked);

    reasoning.push(
        `Found ${lockedBlocks.length} locked blocks that won't be moved`
    );

    const conflictingBlocks: ScheduleBlockInput[] = [];
    const validBlocks: ScheduleBlockInput[] = [];

    for (const block of unlockableBlocks) {
        const blockStart = ensureDate(block.start);
        const blockEnd = ensureDate(block.end);

        const hasConflict = newCalendarEvents.some((event) =>
            isOverlapping(blockStart, blockEnd, event.start, event.end)
        );

        if (hasConflict) {
            conflictingBlocks.push(block);
            const conflictingEvent = newCalendarEvents.find((event) =>
                isOverlapping(blockStart, blockEnd, event.start, event.end)
            );
            changes.push({
                type: "moved",
                taskTitle: block.taskTitle,
                previousStart: blockStart,
                previousEnd: blockEnd,
                reason: `Conflict with "${conflictingEvent?.summary || "new event"}"`,
            });
            reasoning.push(
                `"${block.taskTitle}" conflicts with "${conflictingEvent?.summary}"`
            );
        } else {
            validBlocks.push(block);
        }
    }

    const tasksToReschedule = tasks.filter((task) =>
        conflictingBlocks.some(
            (block) =>
                block.taskId === task.id || block.taskTitle === task.title
        )
    );

    if (tasksToReschedule.length === 0) {
        
        return {
            changes: [],
            newSchedule: currentBlocks,
            reasoning: ["No conflicts detected, schedule unchanged"],
        };
    }

    const allBlockedEvents: CalendarEvent[] = [
        ...newCalendarEvents,
        
        ...validBlocks.map((block) => ({
            id: block.taskId,
            summary: block.taskTitle,
            start: ensureDate(block.start),
            end: ensureDate(block.end),
        })),
        ...lockedBlocks.map((block) => ({
            id: block.taskId,
            summary: block.taskTitle,
            start: ensureDate(block.start),
            end: ensureDate(block.end),
        })),
    ];

    const rescheduleResult = generateSchedule(
        tasksToReschedule,
        allBlockedEvents,
        preferences,
        dateRange
    );

    for (const newBlock of rescheduleResult.blocks) {
        const originalChange = changes.find(
            (c) => c.taskTitle === newBlock.taskTitle && c.type === "moved"
        );
        if (originalChange) {
            originalChange.newStart = ensureDate(newBlock.start);
            originalChange.newEnd = ensureDate(newBlock.end);
        }
    }

    const finalSchedule: ScheduleBlockInput[] = [
        ...lockedBlocks,
        ...validBlocks,
        ...rescheduleResult.blocks,
    ].sort(
        (a, b) => ensureDate(a.start).getTime() - ensureDate(b.start).getTime()
    );

    reasoning.push(...rescheduleResult.reasoning);
    reasoning.push(
        `Rescheduled ${conflictingBlocks.length} tasks with minimal disruption`
    );

    return {
        changes,
        newSchedule: finalSchedule,
        reasoning,
    };
}

function isOverlapping(
    start1: Date,
    end1: Date,
    start2: Date,
    end2: Date
): boolean {
    return isBefore(start1, end2) && isAfter(end1, start2);
}

export function detectScheduleChanges(
    oldBlocks: ScheduleBlockInput[],
    newBlocks: ScheduleBlockInput[]
): ReschedulingChange[] {
    const changes: ReschedulingChange[] = [];
    const oldMap = new Map(oldBlocks.map((b) => [b.taskId, b]));
    const newMap = new Map(newBlocks.map((b) => [b.taskId, b]));

    for (const [taskId, oldBlock] of oldMap) {
        const newBlock = newMap.get(taskId);
        const oldStart = ensureDate(oldBlock.start);
        const oldEnd = ensureDate(oldBlock.end);

        if (!newBlock) {
            changes.push({
                type: "deleted",
                blockId: taskId,
                taskTitle: oldBlock.taskTitle,
                previousStart: oldStart,
                previousEnd: oldEnd,
                reason: "Task removed from schedule",
            });
        } else {
            const newStart = ensureDate(newBlock.start);
            const newEnd = ensureDate(newBlock.end);

            if (
                oldStart.getTime() !== newStart.getTime() ||
                oldEnd.getTime() !== newEnd.getTime()
            ) {
                changes.push({
                    type: "moved",
                    blockId: taskId,
                    taskTitle: oldBlock.taskTitle,
                    previousStart: oldStart,
                    previousEnd: oldEnd,
                    newStart: newStart,
                    newEnd: newEnd,
                    reason: newBlock.reason || "Rescheduled",
                });
            }
        }
    }

    for (const [taskId, newBlock] of newMap) {
        if (!oldMap.has(taskId)) {
            changes.push({
                type: "created",
                blockId: taskId,
                taskTitle: newBlock.taskTitle,
                newStart: ensureDate(newBlock.start),
                newEnd: ensureDate(newBlock.end),
                reason: newBlock.reason || "New task scheduled",
            });
        }
    }

    return changes;
}

export function explainChanges(changes: ReschedulingChange[]): string[] {
    return changes.map((change) => {
        const formatTime = (date: Date) =>
            date.toLocaleTimeString("en-US", {
                hour: "numeric",
                minute: "2-digit",
                hour12: true,
            });
        const formatDate = (date: Date) =>
            date.toLocaleDateString("en-US", {
                weekday: "short",
                month: "short",
                day: "numeric",
            });

        switch (change.type) {
            case "moved":
                return (
                    `📅 "${change.taskTitle}" moved from ` +
                    `${formatDate(change.previousStart!)} ${formatTime(change.previousStart!)} ` +
                    `to ${formatDate(change.newStart!)} ${formatTime(change.newStart!)}. ` +
                    `Reason: ${change.reason}`
                );

            case "deleted":
                return (
                    `❌ "${change.taskTitle}" removed from schedule ` +
                    `(was at ${formatDate(change.previousStart!)} ${formatTime(change.previousStart!)})`
                );

            case "created":
                return (
                    `✅ "${change.taskTitle}" scheduled for ` +
                    `${formatDate(change.newStart!)} ${formatTime(change.newStart!)}`
                );

            default:
                return `"${change.taskTitle}" updated: ${change.reason}`;
        }
    });
}
