import { NextRequest, NextResponse } from "next/server";
import { auth, AuthRequiredError } from "@/lib/auth";
import { generateSchedule } from "@/lib/scheduler";
import { rescheduleWithPriorityPreemption } from "@/lib/rescheduler";
import { getCalendarEvents, CalendarAuthError } from "@/lib/calendarClient";
import { logScheduleGeneration } from "@/lib/auditLog";
import supabase from "@/lib/supabase";
import type { ParsedTask, UserPreferences, ScheduleBlockInput } from "@/lib/types";

export async function POST(request: NextRequest) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const { tasks, dateRange, existingBlocks } = body;

        if (!tasks || !Array.isArray(tasks)) {
            return NextResponse.json(
                { error: "tasks array is required" },
                { status: 400 }
            );
        }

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

        const existingEvents = await getCalendarEvents(
            session.user.id,
            startDate,
            endDate
        );

        const parsedTasks: ParsedTask[] = tasks.map((task: Partial<ParsedTask>) => ({
            id: task.id || `task_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
            title: task.title || "Untitled",
            notes: task.notes,
            priority: task.priority || 3,
            deadline: task.deadline,
            effortMinutes: task.effortMinutes,
            earliestStart: task.earliestStart,
            latestEnd: task.latestEnd,
            fixedStart: task.fixedStart,
            fixedEnd: task.fixedEnd,
            splittable: task.splittable || false,
            preferredTime: task.preferredTime,
            location: task.location,
            recurrence: task.recurrence,
            dependsOn: task.dependsOn || [],
            status: task.status || "pending",
        }));

        const currentBlocks: ScheduleBlockInput[] = existingBlocks || [];
        
        let result;
        let changes = [];
        
        if (currentBlocks.length > 0) {

            const existingTasksInfo: ParsedTask[] = currentBlocks
                .filter(b => b.blockType === "task")
                .map(b => ({
                    id: b.taskId,
                    title: b.taskTitle,
                    priority: 3, 
                    splittable: false,
                    status: "scheduled" as const,
                }));
            
            const preemptResult = rescheduleWithPriorityPreemption(
                currentBlocks,
                parsedTasks,
                existingTasksInfo,
                existingEvents,
                preferences,
                { start: startDate, end: endDate }
            );
            
            result = {
                blocks: preemptResult.newSchedule,
                reasoning: preemptResult.reasoning,
                unscheduledTasks: [],
                warnings: [],
            };
            changes = preemptResult.changes;
        } else {
            
            result = generateSchedule(
                parsedTasks,
                existingEvents,
                preferences,
                { start: startDate, end: endDate }
            );
        }

        await logScheduleGeneration(
            session.user.id,
            parsedTasks.length,
            result.blocks.length,
            result.reasoning
        );

        return NextResponse.json({
            schedule: result.blocks,
            reasoning: result.reasoning,
            unscheduledTasks: result.unscheduledTasks,
            warnings: result.warnings || [],
            changes, 
        });
    } catch (error) {
        console.error("Error generating schedule:", error);

        if (error instanceof CalendarAuthError || error instanceof AuthRequiredError) {
            return NextResponse.json(
                {
                    error: error.message,
                    code: "CALENDAR_AUTH_REQUIRED",
                    requiresReauth: true,
                },
                { status: 401 }
            );
        }
        
        return NextResponse.json(
            {
                error: "Failed to generate schedule",
                details: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 }
        );
    }
}
