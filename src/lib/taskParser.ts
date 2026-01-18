import { GoogleGenerativeAI } from "@google/generative-ai";
import type { ParsedTask, MissingField, TaskParseResult } from "./types";

const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || "");

export class QuotaExceededError extends Error {
    constructor(message: string) {
        super(message);
        this.name = "QuotaExceededError";
    }
}

const TASK_PARSE_SYSTEM_PROMPT = `You are a task parsing assistant for a smart calendar scheduling app. 
Your job is to extract structured task information from natural language input.

TODAY'S DATE IS: {{CURRENT_DATE}}

For each task, extract the following fields:
- title: Clear, concise task title
- notes: Any additional details or context
- priority: 1-5 (1=lowest, 5=highest). Infer from words like "urgent", "important", "critical" = 5, "low priority" = 1-2, default = 3
- deadline: ISO date string if mentioned (e.g., "by Friday 5pm" -> actual date/time)
- effortMinutes: Estimated duration in minutes (e.g., "3 hours" -> 180, "30 mins" -> 30)
- fixedStart: ISO date string for tasks with a SPECIFIC fixed start time. MUST use today's date ({{CURRENT_DATE}}) unless another date is explicitly mentioned.
- fixedEnd: ISO date string for tasks with a SPECIFIC fixed end time. Calculate from fixedStart + duration.
- splittable: Whether task can be split across multiple sessions (infer from "can be split", "across days", etc.)
- preferredTime: "morning" (before 12pm), "afternoon" (12pm-5pm), "evening" (after 5pm), or specific time
- location: Physical location if mentioned
- recurrence: Pattern if mentioned (e.g., "every Monday" -> "weekly:Mon", "daily", etc.)
- dependsOn: Array of task titles/names this task depends on (e.g., "after standup" -> ["standup"])

CRITICAL RULES FOR fixedStart/fixedEnd:
1. Use fixedStart/fixedEnd ONLY when a specific exact time is given (e.g., "10:30am-11:30am", "at 2pm", "meeting at 3pm").
2. Do NOT use fixedStart for tasks with just deadlines (e.g., "by 6pm" is a deadline, not a fixed start).
3. ALWAYS use TODAY'S DATE for fixedStart/fixedEnd when no date is specified. Today is {{CURRENT_DATE}}.
4. For "meeting at 10:30am", use fixedStart = "{{CURRENT_DATE_ONLY}}T10:30:00" (today's date at 10:30am).
5. For time ranges like "10:30am-11:30am", set BOTH fixedStart and fixedEnd using TODAY's date.

Return a JSON object with:
{
  "tasks": [...],
  "missingFields": [
    {
      "taskIndex": 0,
      "taskTitle": "...",
      "field": "effortMinutes|deadline|priority",
      "question": "Human-readable question to ask the user",
      "importance": "required|recommended|optional"
    }
  ]
}

Rules for missingFields:
- effortMinutes is REQUIRED if not provided or inferable
- deadline is RECOMMENDED for work-related tasks
- priority can usually be inferred, so rarely needs asking
- Only ask minimal, targeted questions

Be smart about inference:
- "Quick call" -> ~15 mins
- "Meeting" without duration -> ~60 mins
- "Report", "Presentation" -> probably splittable if long

IMPORTANT: Return ONLY valid JSON, no markdown formatting or code blocks.`;

const MODELS_TO_TRY = ["gemini-2.0-flash", "gemini-2.5-flash", "gemini-2.0-flash-exp"];

const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

export async function parseTasksFromText(
    rawText: string,
    currentDate: Date = new Date()
): Promise<TaskParseResult> {
    
    const dateOnly = currentDate.toISOString().split('T')[0];

    const systemPrompt = TASK_PARSE_SYSTEM_PROMPT
        .replace(/\{\{CURRENT_DATE\}\}/g, currentDate.toISOString())
        .replace(/\{\{CURRENT_DATE_ONLY\}\}/g, dateOnly);

    let lastError: Error | null = null;

    for (const modelName of MODELS_TO_TRY) {
        
        for (let attempt = 0; attempt < 3; attempt++) {
            try {
                if (attempt > 0) {
                    
                    const waitTime = Math.pow(2, attempt) * 1000;
                    console.log(`Retry attempt ${attempt + 1} for ${modelName}, waiting ${waitTime}ms...`);
                    await sleep(waitTime);
                }
                
                const model = genAI.getGenerativeModel({ model: modelName });

                const result = await model.generateContent({
                    contents: [
                        {
                            role: "user",
                            parts: [
                                { text: systemPrompt },
                                { text: `\n\nTasks to parse:\n${rawText}` },
                            ],
                        },
                    ],
                    generationConfig: {
                        temperature: 0.3,
                        responseMimeType: "application/json",
                    },
                });

                const content = result.response.text();
                if (!content) {
                    throw new Error("No response from Gemini");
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

            const tasks: ParsedTask[] = (parsed.tasks || []).map(
                (task: Partial<ParsedTask>, index: number) => ({
                    id: `temp_${index}_${Date.now()}`,
                    title: task.title || "Untitled Task",
                    notes: task.notes || undefined,
                    priority: Math.min(5, Math.max(1, task.priority || 3)),
                    deadline: task.deadline || undefined,
                    effortMinutes: task.effortMinutes || undefined,
                    earliestStart: task.earliestStart || undefined,
                    latestEnd: task.latestEnd || undefined,
                    fixedStart: task.fixedStart || undefined,
                    fixedEnd: task.fixedEnd || undefined,
                    splittable: task.splittable || false,
                    preferredTime: task.preferredTime || undefined,
                    location: task.location || undefined,
                    recurrence: task.recurrence || undefined,
                    dependsOn: task.dependsOn || [],
                    status: "pending" as const,
                })
            );

            for (const task of tasks) {
                if (task.fixedStart || task.fixedEnd) {
                    console.log(`Task "${task.title}" has fixedStart=${task.fixedStart}, fixedEnd=${task.fixedEnd}`);
                }
            }

            const missingFields: MissingField[] = (parsed.missingFields || []).map(
                (field: Partial<MissingField>) => ({
                    taskIndex: field.taskIndex || 0,
                    taskTitle: field.taskTitle || tasks[field.taskIndex || 0]?.title || "",
                    field: field.field || "effortMinutes",
                    question: field.question || `Please provide ${field.field}`,
                    importance: field.importance || "recommended",
                })
            );

            console.log(`Successfully parsed tasks using model: ${modelName}`);
            return { tasks, missingFields, rawText };
            
            } catch (error) {
                console.error(`Error with model ${modelName} (attempt ${attempt + 1}):`, error);
                lastError = error instanceof Error ? error : new Error(String(error));

                const errorMessage = lastError.message;
                if (errorMessage.includes("429") || errorMessage.includes("quota") || 
                    errorMessage.includes("Too Many Requests") || errorMessage.includes("RESOURCE_EXHAUSTED")) {
                    console.log(`Rate limited for ${modelName}, will retry...`);
                    
                    continue;
                }

                break;
            }
        }
    }

    console.error("All models failed, last error:", lastError);

    const errorMessage = lastError?.message || "Unknown error";
    if (errorMessage.includes("429") || errorMessage.includes("quota") || 
        errorMessage.includes("Too Many Requests") || errorMessage.includes("RESOURCE_EXHAUSTED")) {
        throw new QuotaExceededError(
            "AI service is busy. Please wait a moment and try again."
        );
    }
    
    throw new Error(`Failed to parse tasks: ${errorMessage}`);
}

export function applyAnswerToTask(
    task: ParsedTask,
    field: string,
    value: string | number
): ParsedTask {
    const updated = { ...task };

    switch (field) {
        case "effortMinutes":
            updated.effortMinutes =
                typeof value === "number" ? value : parseInt(value as string, 10);
            break;
        case "deadline":
            updated.deadline = value as string;
            break;
        case "priority":
            updated.priority =
                typeof value === "number" ? value : parseInt(value as string, 10);
            break;
        case "preferredTime":
            updated.preferredTime = value as string;
            break;
        case "splittable":
            updated.splittable = String(value) === "true";
            break;
        default:
            
            (updated as any)[field] = value;
    }

    return updated;
}
