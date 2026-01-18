import { GoogleGenerativeAI } from "@google/generative-ai";
import type { ParsedTask, ClarifyingQuestion } from "./types";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

const MODELS_TO_TRY = ["gemini-2.5-flash", "gemini-2.0-flash-exp", "gemini-2.0-flash", "gemini-2.5-pro"];

const CLARIFIER_SYSTEM_PROMPT = `You are a smart scheduling assistant. Your job is to generate minimal, targeted clarifying questions for tasks that are missing critical scheduling information.

For each task with missing information, generate ONLY the questions that are absolutely necessary to schedule confidently.

Guidelines:
1. EFFORT (effortMinutes) is critical - always ask if not provided
2. DEADLINE - ask only for work-related or time-sensitive tasks
3. PRIORITY - only ask if there are multiple competing tasks and it's unclear
4. PREFERRED TIME - ask only for tasks that are typically time-specific (calls, meetings)
5. DEPENDENCIES - only ask if task mentions "after" or seems sequential

Be conversational and friendly. Use the task context to make questions specific.

Examples:
- "Finish report" without effort -> "How long do you think the report will take? (e.g., 2 hours, 30 mins)"
- "Call mom" without time preference -> "When's the best time to call? (morning, afternoon, or evening)"
- Meeting without duration -> assume 60 mins, don't ask

Return a JSON object with a questions array:
{
  "questions": [
    {
      "id": "unique_id",
      "taskIndex": 0,
      "taskTitle": "Task title",
      "field": "effortMinutes|deadline|priority|preferredTime|splittable",
      "question": "Friendly, specific question",
      "type": "text|number|select|datetime|duration",
      "options": ["option1", "option2"],
      "defaultValue": "optional default"
    }
  ]
}

Keep the list SHORT - only ask what's truly needed to schedule.
IMPORTANT: Return ONLY valid JSON, no markdown formatting or code blocks.`;

export async function generateClarifyingQuestions(
    tasks: ParsedTask[]
): Promise<ClarifyingQuestion[]> {
    
    const tasksWithMissing = tasks.map((task, index) => {
        const missing: string[] = [];

        if (!task.effortMinutes) missing.push("effortMinutes");
        if (!task.deadline && isProbablyTimeSensitive(task.title))
            missing.push("deadline");
        if (!task.preferredTime && isProbablyTimeSpecific(task.title))
            missing.push("preferredTime");

        return { task, index, missing };
    });

    const needsClarification = tasksWithMissing.filter((t) => t.missing.length > 0);

    if (needsClarification.length === 0) {
        return [];
    }

    for (const modelName of MODELS_TO_TRY) {
        try {
            const model = genAI.getGenerativeModel({ model: modelName });

            const result = await model.generateContent({
                contents: [
                    {
                        role: "user",
                        parts: [
                            { text: CLARIFIER_SYSTEM_PROMPT },
                            {
                                text: `\n\nTasks needing clarification:\n${JSON.stringify({
                                    tasks: needsClarification.map((t) => ({
                                        index: t.index,
                                        title: t.task.title,
                                        notes: t.task.notes,
                                        missingFields: t.missing,
                                        currentValues: {
                                            priority: t.task.priority,
                                            deadline: t.task.deadline,
                                            effortMinutes: t.task.effortMinutes,
                                            preferredTime: t.task.preferredTime,
                                        },
                                    })),
                                })}`,
                            },
                        ],
                    },
                ],
                generationConfig: {
                    temperature: 0.5,
                    responseMimeType: "application/json",
                },
            });

            const content = result.response.text();
            if (!content) {
                return generateFallbackQuestions(needsClarification);
            }

            let cleanedContent = content.trim();
            if (cleanedContent.startsWith("```json")) {
                cleanedContent = cleanedContent.slice(7);
            }
            if (cleanedContent.startsWith("```")) {
                cleanedContent = cleanedContent.slice(3);
            }
            if (cleanedContent.endsWith("```")) {
                cleanedContent = cleanedContent.slice(0, -3);
            }

            const parsed = JSON.parse(cleanedContent);
            console.log(`Successfully generated clarifying questions using model: ${modelName}`);
            return (parsed.questions || []).map(
                (q: Partial<ClarifyingQuestion>, i: number) => ({
                    id: q.id || `q_${i}_${Date.now()}`,
                    taskIndex: q.taskIndex ?? 0,
                    taskTitle: q.taskTitle || "",
                    field: q.field || "effortMinutes",
                    question: q.question || "Please provide more information",
                    type: q.type || "text",
                    options: q.options,
                    defaultValue: q.defaultValue,
                })
            );
        } catch (error) {
            console.error(`Error with model ${modelName}:`, error);
            
            const errorMessage = error instanceof Error ? error.message : "";
            if (errorMessage.includes("429") || errorMessage.includes("quota")) {
                console.log(`Quota exceeded for ${modelName}, trying next model...`);
                continue;
            }
            
            continue;
        }
    }

    console.log("All models failed, using fallback questions");
    return generateFallbackQuestions(needsClarification);
}

function generateFallbackQuestions(
    tasksWithMissing: Array<{
        task: ParsedTask;
        index: number;
        missing: string[];
    }>
): ClarifyingQuestion[] {
    const questions: ClarifyingQuestion[] = [];

    for (const { task, index, missing } of tasksWithMissing) {
        for (const field of missing) {
            let question: ClarifyingQuestion | null = null;

            switch (field) {
                case "effortMinutes":
                    question = {
                        id: `fallback_${index}_effort`,
                        taskIndex: index,
                        taskTitle: task.title,
                        field: "effortMinutes",
                        question: `How long will "${task.title}" take?`,
                        type: "duration",
                        options: ["15 mins", "30 mins", "1 hour", "2 hours", "3+ hours"],
                    };
                    break;
                case "deadline":
                    question = {
                        id: `fallback_${index}_deadline`,
                        taskIndex: index,
                        taskTitle: task.title,
                        field: "deadline",
                        question: `When does "${task.title}" need to be done by?`,
                        type: "datetime",
                    };
                    break;
                case "preferredTime":
                    question = {
                        id: `fallback_${index}_time`,
                        taskIndex: index,
                        taskTitle: task.title,
                        field: "preferredTime",
                        question: `What time of day works best for "${task.title}"?`,
                        type: "select",
                        options: ["Morning", "Afternoon", "Evening", "Anytime"],
                    };
                    break;
            }

            if (question) questions.push(question);
        }
    }

    return questions;
}

function isProbablyTimeSensitive(title: string): boolean {
    const timeSensitivePatterns =
        /report|submit|deliver|deadline|due|presentation|review|finish|complete/i;
    return timeSensitivePatterns.test(title);
}

function isProbablyTimeSpecific(title: string): boolean {
    const timeSpecificPatterns = /call|meeting|appointment|interview|sync/i;
    return timeSpecificPatterns.test(title);
}
