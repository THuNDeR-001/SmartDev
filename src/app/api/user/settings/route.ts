import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import supabase from "@/lib/supabase";
import { logAction, AuditActions } from "@/lib/auditLog";
import type { UserPreferences } from "@/lib/types";

export async function GET() {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const { data: user, error } = await supabase
            .from("users")
            .select(
                "timezone, work_hours_start, work_hours_end, lunch_start, lunch_end, break_duration_mins, break_after_mins, buffer_mins"
            )
            .eq("id", session.user.id)
            .single();

        if (error && error.code !== "PGRST116") {
            
            console.error("Error fetching user settings:", error);
            return NextResponse.json(
                { error: "Failed to fetch settings" },
                { status: 500 }
            );
        }

        const settings: UserPreferences = {
            timezone: user?.timezone || Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC",
            workHoursStart: user?.work_hours_start || "09:30",
            workHoursEnd: user?.work_hours_end || "18:30",
            lunchStart: user?.lunch_start || "13:00",
            lunchEnd: user?.lunch_end || "14:00",
            breakDurationMins: user?.break_duration_mins || 10,
            breakAfterMins: user?.break_after_mins || 60,
            bufferMins: user?.buffer_mins || 5,
        };

        return NextResponse.json({ settings });
    } catch (error) {
        console.error("Error in GET /api/user/settings:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}

export async function PUT(request: NextRequest) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const {
            timezone,
            workHoursStart,
            workHoursEnd,
            lunchStart,
            lunchEnd,
            breakDurationMins,
            breakAfterMins,
            bufferMins,
        } = body;

        const updateData: Record<string, unknown> = {};

        if (timezone !== undefined) updateData.timezone = timezone;
        if (workHoursStart !== undefined) updateData.work_hours_start = workHoursStart;
        if (workHoursEnd !== undefined) updateData.work_hours_end = workHoursEnd;
        if (lunchStart !== undefined) updateData.lunch_start = lunchStart;
        if (lunchEnd !== undefined) updateData.lunch_end = lunchEnd;
        if (breakDurationMins !== undefined)
            updateData.break_duration_mins = breakDurationMins;
        if (breakAfterMins !== undefined) updateData.break_after_mins = breakAfterMins;
        if (bufferMins !== undefined) updateData.buffer_mins = bufferMins;

        updateData.id = session.user.id;
        updateData.updated_at = new Date().toISOString();

        const { error } = await supabase
            .from("users")
            .upsert(updateData, { onConflict: "id" });

        if (error) {
            console.error("Error updating user settings:", error);
            return NextResponse.json(
                { error: "Failed to update settings" },
                { status: 500 }
            );
        }

        await logAction(session.user.id, AuditActions.SETTINGS_UPDATED, {
            updatedFields: Object.keys(updateData),
        });

        return NextResponse.json({ success: true });
    } catch (error) {
        console.error("Error in PUT /api/user/settings:", error);
        return NextResponse.json(
            { error: "Internal server error" },
            { status: 500 }
        );
    }
}
