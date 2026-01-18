import { NextRequest, NextResponse } from "next/server";
import { auth, getAccessToken, AuthRequiredError } from "@/lib/auth";
import { batchCreateEvents, CalendarAuthError } from "@/lib/calendarClient";
import { logCalendarSync } from "@/lib/auditLog";
import supabase from "@/lib/supabase";
import type { ScheduleBlockInput } from "@/lib/types";

function isValidUUID(str: string): boolean {
    const uuidRegex = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-5][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
    return uuidRegex.test(str);
}

export async function POST(request: NextRequest) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const accessToken = await getAccessToken(session.user.id);
        if (!accessToken) {
            return NextResponse.json(
                { 
                    error: "Calendar access expired. Please sign out and sign in again to reconnect your Google Calendar.",
                    code: "CALENDAR_AUTH_REQUIRED"
                },
                { status: 401 }
            );
        }

        const body = await request.json();
        const { schedule } = body;

        if (!schedule || !Array.isArray(schedule)) {
            return NextResponse.json(
                { error: "schedule array is required" },
                { status: 400 }
            );
        }

        const taskBlocks = schedule.filter(
            (block: ScheduleBlockInput) => block.blockType === "task"
        );

        const eventsToCreate = taskBlocks.map((block: ScheduleBlockInput) => ({
            taskTitle: block.taskTitle,
            summary: block.taskTitle,
            start: new Date(block.start),
            end: new Date(block.end),
        }));

        const eventResults = await batchCreateEvents(session.user.id, eventsToCreate);

        const blocksToInsert = schedule
            .filter((block: ScheduleBlockInput) => {
                
                return !block.taskId || isValidUUID(block.taskId);
            })
            .map((block: ScheduleBlockInput, index: number) => ({
                user_id: session.user.id,
                task_id: block.taskId && isValidUUID(block.taskId) ? block.taskId : null,
                start_time: block.start,
                end_time: block.end,
                calendar_event_id:
                    block.blockType === "task" ? eventResults[index]?.eventId : null,
                locked: block.locked || false,
                reason: block.reason || null,
                block_type: block.blockType,
            }));

        if (blocksToInsert.length > 0) {
            const { error: insertError } = await supabase
                .from("schedule_blocks")
                .insert(blocksToInsert);

            if (insertError) {
                console.error("Error saving schedule blocks:", insertError);
                
            }
        }

        const successCount = eventResults.filter((r) => r.success).length;
        const failedCount = eventResults.filter((r) => !r.success).length;

        await logCalendarSync(session.user.id, successCount, 0, 0);

        return NextResponse.json({
            success: true,
            createdEvents: successCount,
            failedEvents: failedCount,
            eventIds: eventResults.map((r) => r.eventId).filter(Boolean),
        });
    } catch (error) {
        console.error("Error applying schedule:", error);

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
                error: "Failed to apply schedule",
                details: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 }
        );
    }
}
