import supabase from "./supabase";
import type { AuditLogEntry } from "./types";

export async function logAction(
    userId: string,
    action: string,
    details: Record<string, unknown>
): Promise<void> {
    try {
        await supabase.from("audit_logs").insert({
            user_id: userId,
            action,
            details,
        });
    } catch (error) {
        console.error("Failed to create audit log:", error);
        
    }
}

export const AuditActions = {
    TASKS_PARSED: "tasks_parsed",
    CLARIFICATION_ANSWERED: "clarification_answered",
    SCHEDULE_GENERATED: "schedule_generated",
    SCHEDULE_APPLIED: "schedule_applied",
    SCHEDULE_RESCHEDULED: "schedule_rescheduled",
    TASK_CREATED: "task_created",
    TASK_UPDATED: "task_updated",
    TASK_DELETED: "task_deleted",
    BLOCK_LOCKED: "block_locked",
    BLOCK_UNLOCKED: "block_unlocked",
    CALENDAR_SYNCED: "calendar_synced",
    SETTINGS_UPDATED: "settings_updated",
} as const;

export async function getAuditLogs(
    userId: string,
    options?: {
        action?: string;
        limit?: number;
        offset?: number;
        startDate?: Date;
        endDate?: Date;
    }
): Promise<AuditLogEntry[]> {
    let query = supabase
        .from("audit_logs")
        .select("*")
        .eq("user_id", userId)
        .order("created_at", { ascending: false });

    if (options?.action) {
        query = query.eq("action", options.action);
    }

    if (options?.startDate) {
        query = query.gte("created_at", options.startDate.toISOString());
    }

    if (options?.endDate) {
        query = query.lte("created_at", options.endDate.toISOString());
    }

    if (options?.limit) {
        query = query.limit(options.limit);
    }

    if (options?.offset) {
        query = query.range(options.offset, options.offset + (options.limit || 50) - 1);
    }

    const { data, error } = await query;

    if (error) {
        console.error("Failed to fetch audit logs:", error);
        return [];
    }

    return (data || []).map((log) => ({
        action: log.action,
        details: log.details as Record<string, unknown>,
    }));
}

export async function logScheduleGeneration(
    userId: string,
    taskCount: number,
    blockCount: number,
    reasoning: string[]
): Promise<void> {
    await logAction(userId, AuditActions.SCHEDULE_GENERATED, {
        taskCount,
        blockCount,
        reasoning,
        timestamp: new Date().toISOString(),
    });
}

export async function logRescheduling(
    userId: string,
    changes: Array<{
        taskTitle: string;
        type: string;
        reason: string;
    }>
): Promise<void> {
    await logAction(userId, AuditActions.SCHEDULE_RESCHEDULED, {
        changeCount: changes.length,
        changes,
        timestamp: new Date().toISOString(),
    });
}

export async function logCalendarSync(
    userId: string,
    eventsCreated: number,
    eventsUpdated: number,
    eventsDeleted: number
): Promise<void> {
    await logAction(userId, AuditActions.CALENDAR_SYNCED, {
        eventsCreated,
        eventsUpdated,
        eventsDeleted,
        timestamp: new Date().toISOString(),
    });
}
