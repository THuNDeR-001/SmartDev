import { google, calendar_v3 } from "googleapis";
import { getAccessToken, AuthRequiredError } from "./auth";
import type { CalendarEvent, TimeSlot } from "./types";

type Calendar = calendar_v3.Calendar;
type Schema$Event = calendar_v3.Schema$Event;

export class CalendarAuthError extends Error {
    requiresReauth: boolean;
    
    constructor(message: string, requiresReauth: boolean = false) {
        super(message);
        this.name = "CalendarAuthError";
        this.requiresReauth = requiresReauth;
    }
}

async function getCalendarClient(userId: string): Promise<Calendar> {
    try {
        const accessToken = await getAccessToken(userId);
        if (!accessToken) {
            throw new CalendarAuthError("No access token available", true);
        }

        const auth = new google.auth.OAuth2();
        auth.setCredentials({ access_token: accessToken });

        return google.calendar({ version: "v3", auth });
    } catch (error) {
        if (error instanceof AuthRequiredError) {
            throw new CalendarAuthError(error.message, true);
        }
        throw error;
    }
}

export async function getCalendarEvents(
    userId: string,
    timeMin: Date,
    timeMax: Date,
    calendarId: string = "primary"
): Promise<CalendarEvent[]> {
    try {
        const calendar = await getCalendarClient(userId);

        const response = await calendar.events.list({
            calendarId,
            timeMin: timeMin.toISOString(),
            timeMax: timeMax.toISOString(),
            singleEvents: true,
            orderBy: "startTime",
        });

        const events = response.data.items || [];
        return events
            .filter((event: Schema$Event) => event.start && event.end)
            .map((event: Schema$Event) => ({
                id: event.id || "",
                summary: event.summary || "Untitled Event",
                start: event.start?.dateTime
                    ? new Date(event.start.dateTime)
                    : new Date(event.start?.date || ""),
                end: event.end?.dateTime
                    ? new Date(event.end.dateTime)
                    : new Date(event.end?.date || ""),
                isAllDay: !event.start?.dateTime,
            }));
    } catch (error) {
        if (error instanceof CalendarAuthError) {
            throw error; 
        }
        
        if ((error as { status?: number })?.status === 401) {
            throw new CalendarAuthError("Google Calendar authentication expired. Please sign in again.", true);
        }
        console.error("Error fetching calendar events:", error);
        return [];
    }
}

export async function getFreeBusy(
    userId: string,
    timeMin: Date,
    timeMax: Date,
    calendarId: string = "primary"
): Promise<TimeSlot[]> {
    const calendar = await getCalendarClient(userId);
    if (!calendar) return [];

    try {
        const response = await calendar.freebusy.query({
            requestBody: {
                timeMin: timeMin.toISOString(),
                timeMax: timeMax.toISOString(),
                items: [{ id: calendarId }],
            },
        });

        const busySlots =
            response.data.calendars?.[calendarId]?.busy || [];
        return busySlots.map((slot) => ({
            start: new Date(slot.start || ""),
            end: new Date(slot.end || ""),
        }));
    } catch (error) {
        console.error("Error fetching free/busy:", error);
        return [];
    }
}

export async function createCalendarEvent(
    userId: string,
    event: {
        summary: string;
        description?: string;
        start: Date;
        end: Date;
        colorId?: string;
    },
    calendarId: string = "primary"
): Promise<string | null> {
    try {
        const calendar = await getCalendarClient(userId);

        const response = await calendar.events.insert({
            calendarId,
            requestBody: {
                summary: event.summary,
                description: event.description || "Scheduled by SmartDay Planner",
                start: {
                    dateTime: event.start.toISOString(),
                    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                },
                end: {
                    dateTime: event.end.toISOString(),
                    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                },
                colorId: event.colorId,
                reminders: {
                    useDefault: true,
                },
            },
        });

        return response.data.id || null;
    } catch (error) {
        if (error instanceof CalendarAuthError) {
            throw error; 
        }
        
        if ((error as { status?: number })?.status === 401) {
            throw new CalendarAuthError("Google Calendar authentication expired. Please sign in again.", true);
        }
        console.error("Error creating calendar event:", error);
        throw new CalendarAuthError("Failed to create calendar event. Please try again.", false);
    }
}

export async function updateCalendarEvent(
    userId: string,
    eventId: string,
    updates: {
        summary?: string;
        description?: string;
        start?: Date;
        end?: Date;
    },
    calendarId: string = "primary"
): Promise<boolean> {
    const calendar = await getCalendarClient(userId);
    if (!calendar) return false;

    try {
        const updateBody: Schema$Event = {};
        if (updates.summary) updateBody.summary = updates.summary;
        if (updates.description) updateBody.description = updates.description;
        if (updates.start) {
            updateBody.start = {
                dateTime: updates.start.toISOString(),
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            };
        }
        if (updates.end) {
            updateBody.end = {
                dateTime: updates.end.toISOString(),
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
            };
        }

        await calendar.events.patch({
            calendarId,
            eventId,
            requestBody: updateBody,
        });

        return true;
    } catch (error) {
        console.error("Error updating calendar event:", error);
        return false;
    }
}

export async function deleteCalendarEvent(
    userId: string,
    eventId: string,
    calendarId: string = "primary"
): Promise<boolean> {
    try {
        const calendar = await getCalendarClient(userId);

        await calendar.events.delete({
            calendarId,
            eventId,
        });
        return true;
    } catch (error) {
        if (error instanceof CalendarAuthError) {
            throw error; 
        }
        console.error("Error deleting calendar event:", error);
        return false;
    }
}

export async function batchCreateEvents(
    userId: string,
    events: Array<{
        taskTitle?: string;
        summary?: string;
        description?: string;
        start: Date;
        end: Date;
        colorId?: string;
    }>,
    calendarId: string = "primary"
): Promise<Array<{ success: boolean; eventId: string | null }>> {
    const results: Array<{ success: boolean; eventId: string | null }> = [];

    for (const event of events) {
        try {
            const eventId = await createCalendarEvent(
                userId,
                {
                    summary: event.summary || event.taskTitle || "Task",
                    description: event.description,
                    start: event.start,
                    end: event.end,
                    colorId: event.colorId,
                },
                calendarId
            );
            results.push({ success: !!eventId, eventId });
            
            await new Promise((resolve) => setTimeout(resolve, 100));
        } catch (error) {
            
            if (error instanceof CalendarAuthError && error.requiresReauth) {
                throw error;
            }
            
            console.error("Error creating event:", event.summary, error);
            results.push({ success: false, eventId: null });
        }
    }

    return results;
}

export const CALENDAR_COLORS = {
    task: "9", 
    break: "2", 
    buffer: "8", 
    highPriority: "11", 
    meeting: "5", 
};

export function getBlockColor(
    blockType: string,
    priority?: number
): string {
    if (priority && priority >= 4) {
        return CALENDAR_COLORS.highPriority;
    }
    switch (blockType) {
        case "break":
            return CALENDAR_COLORS.break;
        case "buffer":
            return CALENDAR_COLORS.buffer;
        default:
            return CALENDAR_COLORS.task;
    }
}
