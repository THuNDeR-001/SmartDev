import {
    addMinutes,
    isAfter,
    isBefore,
    differenceInMinutes,
    setHours,
    setMinutes,
    startOfDay,
    addDays,
    format,
} from "date-fns";
import type {
    ParsedTask,
    UserPreferences,
    TimeSlot,
    CalendarEvent,
    ScheduleBlockInput,
    ScheduleProposal,
    ScoringWeights,
} from "./types";

interface TaskWithScore {
    task: ParsedTask;
    score: number;
    level: number; 
}

export function generateSchedule(
    tasks: ParsedTask[],
    existingEvents: CalendarEvent[],
    preferences: UserPreferences,
    dateRange: { start: Date; end: Date },
    weights: ScoringWeights = {
        priorityWeight: 0.4,
        deadlineWeight: 0.4,
        effortWeight: 0.2,
    }
): ScheduleProposal {
    const reasoning: string[] = [];
    const warnings: string[] = [];
    const blocks: ScheduleBlockInput[] = [];
    const unscheduledTasks: Array<{
        taskId: string;
        taskTitle: string;
        reason: string;
    }> = [];

    const fixedTimeTasks = tasks.filter(t => t.fixedStart && t.fixedEnd);
    const flexibleTasks = tasks.filter(t => !t.fixedStart || !t.fixedEnd);
    
    const now = new Date();

    const fixedTimeEvents: CalendarEvent[] = [];
    for (const task of fixedTimeTasks) {
        let start = new Date(task.fixedStart!);
        let end = new Date(task.fixedEnd!);

        if (isBefore(start, now)) {
            const originalStart = start;
            const duration = differenceInMinutes(end, start);

            start = setMinutes(setHours(startOfDay(now), start.getHours()), start.getMinutes());
            end = addMinutes(start, duration);

            if (isBefore(start, now)) {
                start = addDays(start, 1);
                end = addMinutes(start, duration);
            }
            
            warnings.push(`Fixed-time task "${task.title}" was in the past (${format(originalStart, "MMM d, h:mm a")}), moved to ${format(start, "MMM d, h:mm a")}`);
        }
        
        blocks.push({
            taskId: task.id || `task_${Date.now()}`,
            taskTitle: task.title,
            start,
            end,
            reason: "Fixed-time task",
            blockType: "task",
            priority: task.priority || 3,
        });

        fixedTimeEvents.push({
            id: task.id || `fixed_${Date.now()}`,
            summary: task.title,
            start,
            end,
        });
        
        reasoning.push(`Scheduled fixed-time task "${task.title}" at ${format(start, "MMM d, h:mm a")} - ${format(end, "h:mm a")}`);
    }

    const sortedTasks = topologicalSort(flexibleTasks);
    reasoning.push(
        `Sorted ${flexibleTasks.length} flexible tasks by dependencies and priority`
    );

    const lunchEvents = createLunchBlockEvents(dateRange, preferences);

    const eventsWithBuffer = extendEventsWithBuffer(existingEvents, preferences.bufferMins);

    const fixedTimeEventsWithBuffer = extendEventsWithBuffer(fixedTimeEvents, preferences.bufferMins);
    
    const allBlockingEvents = [...eventsWithBuffer, ...fixedTimeEventsWithBuffer, ...lunchEvents];

    const availableSlots = calculateAvailableSlots(
        dateRange,
        allBlockingEvents,
        preferences
    );
    reasoning.push(
        `Found ${availableSlots.length} available time slots across the date range (events buffered, lunch blocked)`
    );

    const scoredTasks = scoreAndSortTasks(sortedTasks, dateRange.start, weights);

    const dependentsMap = buildDependentsMap(flexibleTasks);

    let totalWorkMinutes = 0;
    const scheduledTaskIds = new Set<string>();
    const scheduledTaskEndTimes = new Map<string, Date>(); 
    const processedTasks = new Set<string>(); 

    const taskQueue: ParsedTask[] = [];
    const taskScoreMap = new Map<string, number>();

    for (const { task, score } of scoredTasks) {
        taskScoreMap.set(task.id || task.title, score);
    }

    const urgentTasks: ParsedTask[] = [];
    const fillerTasks: ParsedTask[] = [];
    
    for (const { task } of scoredTasks) {
        const priority = task.priority || 3;
        const hasDependencies = task.dependsOn && task.dependsOn.length > 0;
        const hasDependents = dependentsMap.has(task.id || task.title);
        const hasDeadline = !!task.deadline;

        const isFiller = priority <= 2 && !hasDeadline && !hasDependencies && !hasDependents;
        
        if (isFiller) {
            fillerTasks.push(task);
        } else {
            urgentTasks.push(task);
        }
    }

    taskQueue.push(...urgentTasks);

    const scheduleTask = (task: ParsedTask): boolean => {
        const taskKey = task.id || task.title;
        
        if (processedTasks.has(taskKey)) return scheduledTaskIds.has(taskKey);
        processedTasks.add(taskKey);
        
        if (!task.effortMinutes) {
            warnings.push(`Task "${task.title}" has no effort estimate, skipping`);
            unscheduledTasks.push({
                taskId: task.id || "",
                taskTitle: task.title,
                reason: "No effort estimate provided",
            });
            return false;
        }

        const depsSatisfied = checkDependencies(task, scheduledTaskIds, tasks, scheduledTaskEndTimes);
        if (!depsSatisfied.satisfied) {
            
            processedTasks.delete(taskKey); 
            return false;
        }

        if (task.splittable && task.effortMinutes && task.effortMinutes > 30) {
            const splitBlocks = splitTask(
                task,
                availableSlots,
                preferences,
                totalWorkMinutes,
                depsSatisfied.earliestStart
            );
            
            if (splitBlocks.length > 0) {
                
                let totalScheduledMinutes = 0;
                for (const block of splitBlocks) {
                    totalScheduledMinutes += differenceInMinutes(
                        block.end as Date,
                        block.start as Date
                    );
                }

                if (totalScheduledMinutes >= (task.effortMinutes || 60) * 0.9) {
                    blocks.push(...splitBlocks);
                    reasoning.push(
                        `Split "${task.title}" into ${splitBlocks.length} sessions (${totalScheduledMinutes} mins total)`
                    );

                    for (const block of splitBlocks) {
                        const blockStart = block.start as Date;
                        const blockEnd = block.end as Date;
                        
                        for (const slot of availableSlots) {
                            if (
                                (isAfter(blockStart, slot.start) || blockStart.getTime() === slot.start.getTime()) &&
                                (isBefore(blockEnd, slot.end) || blockEnd.getTime() === slot.end.getTime())
                            ) {
                                consumeSlot(availableSlots, slot, blockStart, blockEnd);
                                break;
                            }
                        }
                        const blockDuration = differenceInMinutes(blockEnd, blockStart);
                        totalWorkMinutes += blockDuration;

                        if (preferences.bufferMins > 0) {
                            const bufferEnd = addMinutes(blockEnd, preferences.bufferMins);
                            blocks.push({
                                taskId: `buffer_${block.taskId}`,
                                taskTitle: `Buffer`,
                                start: blockEnd,
                                end: bufferEnd,
                                reason: "Buffer time between tasks",
                                blockType: "buffer",
                            });
                            
                            for (const slot of availableSlots) {
                                if (
                                    (isAfter(blockEnd, slot.start) || blockEnd.getTime() === slot.start.getTime()) &&
                                    (isBefore(bufferEnd, slot.end) || bufferEnd.getTime() === slot.end.getTime())
                                ) {
                                    consumeSlot(availableSlots, slot, blockEnd, bufferEnd);
                                    break;
                                }
                            }
                        }
                    }

                    const lastBlock = splitBlocks[splitBlocks.length - 1];
                    scheduledTaskEndTimes.set(taskKey, lastBlock.end as Date);
                    scheduledTaskIds.add(taskKey);
                    return true;
                }
            }
            
        }

        const placement = findBestSlot(
            task,
            availableSlots,
            preferences,
            totalWorkMinutes,
            depsSatisfied.earliestStart
        );

        if (placement) {
            const { slot, startTime, endTime, reason } = placement;

            blocks.push({
                taskId: task.id || `task_${Date.now()}`,
                taskTitle: task.title,
                start: startTime,
                end: endTime,
                reason,
                blockType: "task",
                priority: task.priority || 3,
            });

            reasoning.push(
                `Scheduled "${task.title}" at ${format(startTime, "EEE MMM d, h:mm a")} - ${reason}`
            );

            consumeSlot(availableSlots, slot, startTime, endTime);
            const taskDuration = differenceInMinutes(endTime, startTime);
            totalWorkMinutes += taskDuration;

            scheduledTaskEndTimes.set(taskKey, endTime);

            scheduledTaskIds.add(taskKey);

            if (preferences.bufferMins > 0) {
                const bufferEnd = addMinutes(endTime, preferences.bufferMins);
                blocks.push({
                    taskId: `buffer_${task.id}`,
                    taskTitle: `Buffer after ${task.title}`,
                    start: endTime,
                    end: bufferEnd,
                    reason: "Buffer time between tasks",
                    blockType: "buffer",
                });
                
                for (const s of availableSlots) {
                    if (
                        (isAfter(endTime, s.start) || endTime.getTime() === s.start.getTime()) &&
                        (isBefore(bufferEnd, s.end) || bufferEnd.getTime() === s.end.getTime())
                    ) {
                        consumeSlot(availableSlots, s, endTime, bufferEnd);
                        break;
                    }
                }
            }

            const isFocusTask = checkIfFocusTask(task.title);
            if (
                taskDuration >= preferences.breakAfterMins && isFocusTask
            ) {
                const breakStart = addMinutes(endTime, preferences.bufferMins);
                const breakEnd = addMinutes(breakStart, preferences.breakDurationMins);
                blocks.push({
                    taskId: `break_${blocks.length}`,
                    taskTitle: "Scheduled Break",
                    start: breakStart,
                    end: breakEnd,
                    reason: `Break after ${taskDuration} mins of focus work`,
                    blockType: "break",
                });
                
                for (const s of availableSlots) {
                    if (
                        (isAfter(breakStart, s.start) || breakStart.getTime() === s.start.getTime()) &&
                        (isBefore(breakEnd, s.end) || breakEnd.getTime() === s.end.getTime())
                    ) {
                        consumeSlot(availableSlots, s, breakStart, breakEnd);
                        break;
                    }
                }
                reasoning.push(
                    `Added ${preferences.breakDurationMins}-min break after focus session`
                );
            }
            return true;
        } else {
            unscheduledTasks.push({
                taskId: task.id || "",
                taskTitle: task.title,
                reason: "No available slot found within the date range",
            });
            warnings.push(
                `Could not schedule "${task.title}" - no available slots`
            );
            return false;
        }
    };

    while (taskQueue.length > 0) {
        const task = taskQueue.shift()!;
        const taskKey = task.id || task.title;
        
        if (processedTasks.has(taskKey)) continue;
        
        const scheduled = scheduleTask(task);

        if (scheduled && dependentsMap.has(taskKey)) {
            const dependents = dependentsMap.get(taskKey)!;
            
            const sortedDependents = dependents
                .filter(dep => !processedTasks.has(dep.id || dep.title))
                .sort((a, b) => {
                    const scoreA = taskScoreMap.get(a.id || a.title) || 0;
                    const scoreB = taskScoreMap.get(b.id || b.title) || 0;
                    return scoreB - scoreA;
                });
            
            taskQueue.unshift(...sortedDependents);
        }
    }

    for (const task of fillerTasks) {
        if (!processedTasks.has(task.id || task.title)) {
            scheduleTask(task);
        }
    }

    return { blocks, reasoning, warnings, unscheduledTasks };
}

function extendEventsWithBuffer(
    events: CalendarEvent[],
    bufferMins: number
): CalendarEvent[] {
    if (bufferMins <= 0) return events;

    const sortedEvents = [...events].sort(
        (a, b) => a.start.getTime() - b.start.getTime()
    );
    
    const extendedEvents: CalendarEvent[] = [];
    
    for (let i = 0; i < sortedEvents.length; i++) {
        const event = sortedEvents[i];

        if (event.isAllDay) {
            extendedEvents.push(event);
            continue;
        }

        if (event.summary?.toLowerCase().includes('lunch')) {
            extendedEvents.push(event);
            continue;
        }

        let bufferedEnd = addMinutes(event.end, bufferMins);

        const nextEvent = sortedEvents[i + 1];
        if (nextEvent && !nextEvent.isAllDay) {
            if (isBefore(nextEvent.start, bufferedEnd)) {

                bufferedEnd = nextEvent.start;
            }
        }
        
        extendedEvents.push({
            ...event,
            end: bufferedEnd,
        });
    }
    
    return extendedEvents;
}

function buildDependentsMap(tasks: ParsedTask[]): Map<string, ParsedTask[]> {
    const dependentsMap = new Map<string, ParsedTask[]>();
    
    for (const task of tasks) {
        if (task.dependsOn && task.dependsOn.length > 0) {
            for (const parentName of task.dependsOn) {
                
                const parentKey = parentName.toLowerCase();
                const parentTask = tasks.find(
                    t => (t.title.toLowerCase() === parentKey) || 
                         (t.id?.toLowerCase() === parentKey)
                );
                
                if (parentTask) {
                    const key = parentTask.id || parentTask.title;
                    if (!dependentsMap.has(key)) {
                        dependentsMap.set(key, []);
                    }
                    dependentsMap.get(key)!.push(task);
                }
            }
        }
    }
    
    return dependentsMap;
}

function checkIfFocusTask(taskTitle: string): boolean {
    const nonFocusPatterns = [
        /gym/i,
        /workout/i,
        /exercise/i,
        /call/i,
        /phone/i,
        /meeting/i,
        /lunch/i,
        /break/i,
        /walk/i,
        /errand/i,
        /appointment/i,
        /doctor/i,
        /dentist/i,
        /pickup/i,
        /drop.?off/i,
        /commute/i,
        /travel/i,
        /coffee/i,
        /chat/i,
        /catch.?up/i,
        /check.?in/i,
    ];
    
    for (const pattern of nonFocusPatterns) {
        if (pattern.test(taskTitle)) {
            return false;
        }
    }
    return true;
}

function createLunchBlockEvents(
    dateRange: { start: Date; end: Date },
    preferences: UserPreferences
): CalendarEvent[] {
    const lunchEvents: CalendarEvent[] = [];
    let currentDay = startOfDay(dateRange.start);
    const endDay = dateRange.end;

    const [lunchStartHour, lunchStartMin] = preferences.lunchStart
        .split(":")
        .map(Number);
    const [lunchEndHour, lunchEndMin] = preferences.lunchEnd
        .split(":")
        .map(Number);

    while (isBefore(currentDay, endDay)) {
        const lunchStart = setMinutes(
            setHours(currentDay, lunchStartHour),
            lunchStartMin
        );
        const lunchEnd = setMinutes(
            setHours(currentDay, lunchEndHour),
            lunchEndMin
        );

        lunchEvents.push({
            id: `lunch_${format(currentDay, "yyyy-MM-dd")}`,
            summary: "Lunch (blocked)",
            start: lunchStart,
            end: lunchEnd,
            isAllDay: false,
        });

        currentDay = addDays(currentDay, 1);
    }

    return lunchEvents;
}

function topologicalSort(tasks: ParsedTask[]): TaskWithScore[] {
    const taskMap = new Map<string, ParsedTask>();
    const levels = new Map<string, number>();

    for (const task of tasks) {
        taskMap.set(task.title.toLowerCase(), task);
        taskMap.set(task.id || task.title, task);
    }

    function getLevel(task: ParsedTask, visited: Set<string>): number {
        const key = task.id || task.title;
        if (levels.has(key)) return levels.get(key)!;
        if (visited.has(key)) return 0; 

        visited.add(key);

        if (!task.dependsOn || task.dependsOn.length === 0) {
            levels.set(key, 0);
            return 0;
        }

        let maxDepLevel = 0;
        for (const depName of task.dependsOn) {
            const depTask = taskMap.get(depName.toLowerCase());
            if (depTask) {
                const depLevel = getLevel(depTask, visited);
                maxDepLevel = Math.max(maxDepLevel, depLevel + 1);
            }
        }

        levels.set(key, maxDepLevel);
        return maxDepLevel;
    }

    for (const task of tasks) {
        getLevel(task, new Set());
    }

    return tasks
        .map((task) => ({
            task,
            score: 0,
            level: levels.get(task.id || task.title) || 0,
        }))
        .sort((a, b) => a.level - b.level);
}

function scoreAndSortTasks(
    tasks: TaskWithScore[],
    referenceDate: Date,
    weights: ScoringWeights
): TaskWithScore[] {
    const now = referenceDate.getTime();
    const oneWeek = 7 * 24 * 60 * 60 * 1000;

    return tasks
        .map(({ task, level }) => {
            let score = 0;

            const priorityScore = (task.priority || 3) / 5;
            score += priorityScore * weights.priorityWeight;

            if (task.deadline) {
                const deadlineTime = new Date(task.deadline).getTime();
                const timeUntilDeadline = deadlineTime - now;
                const deadlineScore = Math.max(
                    0,
                    1 - timeUntilDeadline / oneWeek
                );
                score += deadlineScore * weights.deadlineWeight;
            }

            const effortMins = task.effortMinutes || 60;
            const effortScore = 1 - Math.min(1, effortMins / 240);
            score += effortScore * weights.effortWeight;

            return { task, score, level };
        })
        .sort((a, b) => {
            
            if (a.level !== b.level) return a.level - b.level;
            return b.score - a.score;
        });
}

function calculateAvailableSlots(
    dateRange: { start: Date; end: Date },
    existingEvents: CalendarEvent[],
    preferences: UserPreferences
): TimeSlot[] {
    const slots: TimeSlot[] = [];
    let currentDay = startOfDay(dateRange.start);
    const endDay = dateRange.end;
    const now = new Date(); 

    while (isBefore(currentDay, endDay)) {
        
        const [workStartHour, workStartMin] = preferences.workHoursStart
            .split(":")
            .map(Number);
        const [workEndHour, workEndMin] = preferences.workHoursEnd
            .split(":")
            .map(Number);
        const [lunchStartHour, lunchStartMin] = preferences.lunchStart
            .split(":")
            .map(Number);
        const [lunchEndHour, lunchEndMin] = preferences.lunchEnd
            .split(":")
            .map(Number);

        const workStart = setMinutes(
            setHours(currentDay, workStartHour),
            workStartMin
        );
        const workEnd = setMinutes(setHours(currentDay, workEndHour), workEndMin);
        const lunchStart = setMinutes(
            setHours(currentDay, lunchStartHour),
            lunchStartMin
        );
        const lunchEnd = setMinutes(
            setHours(currentDay, lunchEndHour),
            lunchEndMin
        );

        if (isBefore(workStart, lunchStart)) {
            
            const effectiveStart = isAfter(now, workStart) ? now : workStart;
            if (isBefore(effectiveStart, lunchStart)) {
                
                if (differenceInMinutes(lunchStart, effectiveStart) >= 15) {
                    slots.push({ start: effectiveStart, end: lunchStart });
                }
            }
        }

        if (isBefore(lunchEnd, workEnd)) {
            
            const effectiveStart = isAfter(now, lunchEnd) ? now : lunchEnd;
            if (isBefore(effectiveStart, workEnd)) {
                
                if (differenceInMinutes(workEnd, effectiveStart) >= 15) {
                    slots.push({ start: effectiveStart, end: workEnd });
                }
            }
        }

        currentDay = addDays(currentDay, 1);
    }

    const finalSlots: TimeSlot[] = [];
    for (const slot of slots) {

        const eventsDuringSlot = existingEvents.filter((event) => {
            const eventStart = event.start.getTime();
            const eventEnd = event.end.getTime();
            const slotStart = slot.start.getTime();
            const slotEnd = slot.end.getTime();

            return !(eventEnd <= slotStart || eventStart >= slotEnd);
        });

        if (eventsDuringSlot.length === 0) {
            finalSlots.push(slot);
        } else {
            
            let currentStart = slot.start;
            for (const event of eventsDuringSlot.sort(
                (a, b) => a.start.getTime() - b.start.getTime()
            )) {
                if (isBefore(currentStart, event.start)) {
                    const gapMinutes = differenceInMinutes(event.start, currentStart);
                    if (gapMinutes >= 15) {
                        
                        finalSlots.push({ start: currentStart, end: event.start });
                    }
                }
                
                if (isAfter(event.end, currentStart)) {
                    currentStart = event.end;
                }
            }
            
            if (isBefore(currentStart, slot.end)) {
                const gapMinutes = differenceInMinutes(slot.end, currentStart);
                if (gapMinutes >= 15) {
                    finalSlots.push({ start: currentStart, end: slot.end });
                }
            }
        }
    }

    return finalSlots;
}

function findBestSlot(
    task: ParsedTask,
    slots: TimeSlot[],
    preferences: UserPreferences,
    totalWorkMinutes: number,
    earliestStart?: Date
): {
    slot: TimeSlot;
    startTime: Date;
    endTime: Date;
    reason: string;
} | null {
    const effortMins = task.effortMinutes || 60;

    let candidateSlots = [...slots];

    if (task.preferredTime) {
        candidateSlots = slots.filter((slot) => {
            const hour = slot.start.getHours();
            switch (task.preferredTime?.toLowerCase()) {
                case "morning":
                    return hour < 12;
                case "afternoon":
                    return hour >= 12 && hour < 17;
                case "evening":
                    return hour >= 17;
                default:
                    return true;
            }
        });

        if (candidateSlots.length === 0) {
            candidateSlots = slots;
        }
    }

    if (earliestStart) {
        candidateSlots = candidateSlots.filter(
            (slot) =>
                isAfter(slot.end, earliestStart) || slot.end.getTime() === earliestStart.getTime()
        );
    }

    for (const slot of candidateSlots) {
        const slotDuration = differenceInMinutes(slot.end, slot.start);
        if (slotDuration >= effortMins) {
            const startTime =
                earliestStart && isAfter(earliestStart, slot.start)
                    ? earliestStart
                    : slot.start;
            const endTime = addMinutes(startTime, effortMins);

            if (isBefore(endTime, slot.end) || endTime.getTime() === slot.end.getTime()) {
                let reason = `Placed in first available ${task.preferredTime || ""} slot`;
                if (task.priority >= 4) {
                    reason = `High priority task scheduled early`;
                }
                if (task.deadline) {
                    const daysUntilDeadline = Math.ceil(
                        (new Date(task.deadline).getTime() - startTime.getTime()) /
                        (1000 * 60 * 60 * 24)
                    );
                    if (daysUntilDeadline <= 1) {
                        reason = `Urgent: deadline within 24 hours`;
                    } else if (daysUntilDeadline <= 3) {
                        reason = `Deadline approaching in ${daysUntilDeadline} days`;
                    }
                }

                return { slot, startTime, endTime, reason };
            }
        }
    }

    return null;
}

function splitTask(
    task: ParsedTask,
    slots: TimeSlot[],
    preferences: UserPreferences,
    totalWorkMinutes: number,
    earliestStart?: Date
): ScheduleBlockInput[] {
    const blocks: ScheduleBlockInput[] = [];
    const effortMins = task.effortMinutes || 120;
    const maxSessionLength = 60; 
    const minSessionLength = 30; 
    let remainingEffort = effortMins;
    let sessionNumber = 1;

    const candidateSlots = [...slots].sort((a, b) => a.start.getTime() - b.start.getTime());

    let minStartTime = earliestStart;

    for (let i = 0; i < candidateSlots.length && remainingEffort > 0; i++) {
        const slot = candidateSlots[i];

        let effectiveStart = slot.start;

        if (minStartTime) {
            if (isBefore(slot.end, minStartTime) || slot.end.getTime() === minStartTime.getTime()) {
                
                continue;
            }
            if (isAfter(minStartTime, slot.start)) {
                effectiveStart = minStartTime;
            }
        }
        
        const slotDuration = differenceInMinutes(slot.end, effectiveStart);
        
        if (slotDuration < minSessionLength) {
            continue; 
        }

        const sessionDuration = Math.min(
            maxSessionLength,
            slotDuration,
            remainingEffort
        );

        if (sessionDuration >= minSessionLength) {
            const partEnd = addMinutes(effectiveStart, sessionDuration);
            
            blocks.push({
                taskId: `${task.id}_part${sessionNumber}`,
                taskTitle: `${task.title} (Part ${sessionNumber})`,
                start: effectiveStart,
                end: partEnd,
                reason: `Part ${sessionNumber} of split task`,
                blockType: "task",
            });
            remainingEffort -= sessionDuration;
            sessionNumber++;

            minStartTime = addMinutes(partEnd, preferences.bufferMins);
        }
    }

    return blocks;
}

function matchesPreferredTime(hour: number, preferredTime?: string): boolean {
    if (!preferredTime) return true;
    switch (preferredTime.toLowerCase()) {
        case "morning":
            return hour < 12;
        case "afternoon":
            return hour >= 12 && hour < 17;
        case "evening":
            return hour >= 17;
        default:
            return true;
    }
}

function checkDependencies(
    task: ParsedTask,
    scheduledTaskIds: Set<string>,
    allTasks: ParsedTask[],
    scheduledTaskEndTimes: Map<string, Date>
): { satisfied: boolean; earliestStart?: Date } {
    if (!task.dependsOn || task.dependsOn.length === 0) {
        return { satisfied: true };
    }

    let latestDependencyEnd: Date | undefined;

    for (const depName of task.dependsOn) {
        const depTask = allTasks.find(
            (t) =>
                t.title.toLowerCase() === depName.toLowerCase() ||
                t.id === depName
        );
        
        if (depTask) {
            const depKey = depTask.id || depTask.title;
            if (!scheduledTaskIds.has(depKey)) {
                return { satisfied: false };
            }

            const depEndTime = scheduledTaskEndTimes.get(depKey);
            if (depEndTime) {
                if (!latestDependencyEnd || depEndTime > latestDependencyEnd) {
                    latestDependencyEnd = depEndTime;
                }
            }
        }
    }

    return { 
        satisfied: true, 
        earliestStart: latestDependencyEnd 
    };
}

function consumeSlot(
    slots: TimeSlot[],
    usedSlot: TimeSlot,
    usedStart: Date,
    usedEnd: Date
): void {
    const slotIndex = slots.findIndex(
        (s) =>
            s.start.getTime() === usedSlot.start.getTime() &&
            s.end.getTime() === usedSlot.end.getTime()
    );

    if (slotIndex === -1) return;

    slots.splice(slotIndex, 1);

    if (isBefore(usedSlot.start, usedStart)) {
        const gapMinutes = differenceInMinutes(usedStart, usedSlot.start);
        if (gapMinutes >= 15) {
            slots.splice(slotIndex, 0, { start: usedSlot.start, end: usedStart });
        }
    }

    if (isBefore(usedEnd, usedSlot.end)) {
        const gapMinutes = differenceInMinutes(usedSlot.end, usedEnd);
        if (gapMinutes >= 15) {
            slots.splice(slotIndex, 0, { start: usedEnd, end: usedSlot.end });
        }
    }

    slots.sort((a, b) => a.start.getTime() - b.start.getTime());
}

export { calculateAvailableSlots, scoreAndSortTasks, topologicalSort };
