import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { parseTasksFromText, QuotaExceededError } from "@/lib/taskParser";
import { logAction, AuditActions } from "@/lib/auditLog";

export async function POST(request: NextRequest) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const { rawText } = body;

        if (!rawText || typeof rawText !== "string") {
            return NextResponse.json(
                { error: "rawText is required and must be a string" },
                { status: 400 }
            );
        }

        const result = await parseTasksFromText(rawText);

        await logAction(session.user.id, AuditActions.TASKS_PARSED, {
            taskCount: result.tasks.length,
            missingFieldCount: result.missingFields.length,
        });

        return NextResponse.json(result);
    } catch (error) {
        console.error("Error parsing tasks:", error);

        if (error instanceof QuotaExceededError) {
            return NextResponse.json(
                {
                    error: "AI service is temporarily unavailable. Please try again in a few minutes.",
                    code: "QUOTA_EXCEEDED",
                },
                { status: 429 }
            );
        }
        
        return NextResponse.json(
            {
                error: "Failed to parse tasks",
                details: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 }
        );
    }
}
