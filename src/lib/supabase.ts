import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;

export const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: {
        autoRefreshToken: false,
        persistSession: false,
    },
});

export interface DbUser {
    id: string;
    name: string | null;
    email: string | null;
    email_verified: string | null;
    image: string | null;
    timezone: string;
    work_hours_start: string;
    work_hours_end: string;
    lunch_start: string;
    lunch_end: string;
    break_duration_mins: number;
    break_after_mins: number;
    buffer_mins: number;
    created_at: string;
    updated_at: string;
}

export interface DbAccount {
    id: string;
    user_id: string;
    type: string;
    provider: string;
    provider_account_id: string;
    refresh_token: string | null;
    access_token: string | null;
    expires_at: number | null;
    token_type: string | null;
    scope: string | null;
    id_token: string | null;
    session_state: string | null;
}

export interface DbTask {
    id: string;
    user_id: string;
    title: string;
    notes: string | null;
    priority: number;
    deadline: string | null;
    effort_minutes: number | null;
    earliest_start: string | null;
    latest_end: string | null;
    splittable: boolean;
    preferred_time: string | null;
    location: string | null;
    recurrence: string | null;
    status: "pending" | "scheduled" | "completed" | "cancelled";
    created_at: string;
    updated_at: string;
}

export interface DbScheduleBlock {
    id: string;
    user_id: string;
    task_id: string | null;
    start_time: string;
    end_time: string;
    calendar_event_id: string | null;
    locked: boolean;
    reason: string | null;
    block_type: "task" | "break" | "buffer";
    created_at: string;
    updated_at: string;
}

export interface DbAuditLog {
    id: string;
    user_id: string;
    action: string;
    details: Record<string, unknown> | null;
    created_at: string;
}

export default supabase;
