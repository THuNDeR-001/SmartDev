

export interface ParsedTask {
    id?: string;
    title: string;
    notes?: string;
    priority: number; 
    deadline?: string; 
    effortMinutes?: number;
    earliestStart?: string;
    latestEnd?: string;
    fixedStart?: string; 
    fixedEnd?: string;   
    splittable: boolean;
    preferredTime?: "morning" | "afternoon" | "evening" | string;
    location?: string;
    recurrence?: string;
    dependsOn?: string[]; 
    status: "pending" | "scheduled" | "completed" | "cancelled";
}

export interface MissingField {
    taskIndex: number;
    taskTitle: string;
    field: string;
    question: string;
    importance: "required" | "recommended" | "optional";
}

export interface ClarifyingQuestion {
    id: string;
    taskIndex: number;
    taskTitle: string;
    field: string;
    question: string;
    type: "text" | "number" | "select" | "datetime" | "duration";
    options?: string[];
    defaultValue?: string | number;
}

export interface UserPreferences {
    timezone: string;
    workHoursStart: string; 
    workHoursEnd: string;
    lunchStart: string;
    lunchEnd: string;
    breakDurationMins: number;
    breakAfterMins: number;
    bufferMins: number;
}

export interface TimeSlot {
    start: Date;
    end: Date;
}

export interface CalendarEvent {
    id: string;
    summary: string;
    start: Date;
    end: Date;
    isAllDay?: boolean;
}

export interface ScheduleBlockInput {
    taskId: string;
    taskTitle: string;
    start: Date | string;
    end: Date | string;
    reason: string;
    blockType: "task" | "break" | "buffer";
    locked?: boolean;
    priority?: number; 
}

export interface ScheduleProposal {
    blocks: ScheduleBlockInput[];
    reasoning: string[];
    warnings: string[];
    unscheduledTasks: Array<{
        taskId: string;
        taskTitle: string;
        reason: string;
    }>;
}

export interface ReschedulingChange {
    type: "moved" | "deleted" | "created";
    blockId?: string;
    taskTitle: string;
    previousStart?: Date;
    previousEnd?: Date;
    newStart?: Date;
    newEnd?: Date;
    reason: string;
}

export interface TaskParseResult {
    tasks: ParsedTask[];
    missingFields: MissingField[];
    rawText: string;
}

export interface AuditLogEntry {
    action: string;
    details: Record<string, unknown>;
}

export interface ScoringWeights {
    priorityWeight: number;
    deadlineWeight: number;
    effortWeight: number;
}

export const DEFAULT_SCORING_WEIGHTS: ScoringWeights = {
    priorityWeight: 0.4,
    deadlineWeight: 0.4,
    effortWeight: 0.2,
};

export const DEFAULT_USER_PREFERENCES: UserPreferences = {
    timezone: "UTC",
    workHoursStart: "09:30",
    workHoursEnd: "18:30",
    lunchStart: "13:00",
    lunchEnd: "14:00",
    breakDurationMins: 10,
    breakAfterMins: 60,
    bufferMins: 5,
};
