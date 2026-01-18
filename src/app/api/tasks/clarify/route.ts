import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { generateClarifyingQuestions } from "@/lib/clarifier";
import type { ParsedTask } from "@/lib/types";

export async function POST(request: NextRequest) {
    try {
        const session = await auth();

        if (!session?.user?.id) {
            return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
        }

        const body = await request.json();
        const { tasks } = body;

        if (!tasks || !Array.isArray(tasks)) {
            return NextResponse.json(
                { error: "tasks array is required" },
                { status: 400 }
            );
        }

        const questions = await generateClarifyingQuestions(tasks as ParsedTask[]);

        return NextResponse.json({ questions });
    } catch (error) {
        console.error("Error generating clarifying questions:", error);
        return NextResponse.json(
            {
                error: "Failed to generate clarifying questions",
                details: error instanceof Error ? error.message : "Unknown error",
            },
            { status: 500 }
        );
    }
}
