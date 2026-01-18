import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getCalendarEvents } from "@/lib/calendarClient";
import {
    rescheduleWithMinimalChanges,
    explainChanges,
} from "@/lib/rescheduler";
import { logRescheduling } from "@/lib/auditLog";
import supabase from "@/lib/supabase";
import type { UserPreferences, ScheduleBlockInput } from "@/lib/types";

export async function POST(request: NextRequest) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const { dateRange } = body;

        if (!dateRange?.start || !dateRange?.end) {
            return NextResponse.json(
                { error: "dateRange with start and end is required" },
                { status: 400 }
            );
        }

        const startDate = new Date(dateRange.start);
        const endDate = new Date(dateRange.end);

        const { data: user, error: userError } = await supabase
            .from("users")
            .select(
                "timezone, work_hours_start, work_hours_end, lunch_start, lunch_end, break_duration_mins, break_after_mins, buffer_mins"
            )
            .eq("id", session.user.id)
            .single();

        if (userError && userError.code !== "PGRST116") {
            console.error("Error fetching user preferences:", userError);
        }

        const preferences: UserPreferences = {
            timezone: user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
            workHoursStart: user?.work_hours_start || "09:30",
            workHoursEnd: user?.work_hours_end || "18:30",
            lunchStart: user?.lunch_start || "13:00",
            lunchEnd: user?.lunch_end || "14:00",
            breakDurationMins: user?.break_duration_mins || 10,
            breakAfterMins: user?.break_after_mins || 60,
            bufferMins: user?.buffer_mins || 5,
        };

        const { data: currentBlocks } = await supabase
            .from("schedule_blocks")
            .select("*, tasks(*)")
            .eq("user_id", session.user.id)
            .gte("start_time", startDate.toISOString())
            .lte("end_time", endDate.toISOString())
            .order("start_time", { ascending: true });

        const currentBlockInputs: ScheduleBlockInput[] = (currentBlocks || []).map(
            (block: Record<string, unknown>) => ({
                taskId: (block.task_id as string) || (block.id as string),
                taskTitle:
                    ((block.tasks as Record<string, unknown>)?.title as string) ||
                    "Unknown Task",
                start: block.start_time as string,
                end: block.end_time as string,
                reason: (block.reason as string) || "",
                blockType: block.block_type as "task" | "break" | "buffer",
                locked: block.locked as boolean,
            })
        );

        const { data: tasks } = await supabase
            .from("tasks")
            .select("*")
            .eq("user_id", session.user.id)
            .in("status", ["pending", "scheduled"]);

        const parsedTasks = (tasks || []).map((task: Record<string, unknown>) => ({
            id: task.id as string,
            title: task.title as string,
            notes: task.notes as string | undefined,
            priority: task.priority as number,
            deadline: task.deadline
                ? new Date(task.deadline as string).toISOString()
                : undefined,
            effortMinutes: task.effort_minutes as number | undefined,
            earliestStart: task.earliest_start
                ? new Date(task.earliest_start as string).toISOString()
                : undefined,
            latestEnd: task.latest_end
                ? new Date(task.latest_end as string).toISOString()
                : undefined,
            splittable: task.splittable as boolean,
            preferredTime: task.preferred_time as string | undefined,
            location: task.location as string | undefined,
            recurrence: task.recurrence as string | undefined,
            dependsOn: [] as string[],
            status: task.status as "pending" | "scheduled" | "completed" | "cancelled",
        }));

        const calendarEvents = await getCalendarEvents(
            session.user.id,
            startDate,
            endDate
        );

        const existingEventIds = new Set(
            (currentBlocks || [])
                .filter((b: Record<string, unknown>) => b.calendar_event_id)
                .map((b: Record<string, unknown>) => b.calendar_event_id)
        );
        const newExternalEvents = calendarEvents.filter(
            (event) => !existingEventIds.has(event.id)
        );

        const result = rescheduleWithMinimalChanges(
            currentBlockInputs,
            newExternalEvents,
            parsedTasks,
            preferences,
            { start: startDate, end: endDate }
        );

        const explanations = explainChanges(result.changes);

        if (result.changes.length > 0) {
            await logRescheduling(
                session.user.id,
                result.changes.map((c) => ({
                    taskTitle: c.taskTitle,
                    type: c.type,
                    reason: c.reason,
                }))
            );
        }

        return NextResponse.json({
            changes: result.changes,
            newSchedule: result.newSchedule,
            reasoning: result.reasoning,
            explanations,
            newExternalEventsCount: newExternalEvents.length,
        });
    } catch (error) {
        console.error("Error resyncing schedule:", error);
        return NextResponse.json(
            {
                error: "Failed to resync schedule",
                details: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 }
        );
    }
}
