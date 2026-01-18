# SmartDay Planner

An AI-powered task scheduling application that intelligently plans your day by understanding natural language input and syncing with Google Calendar.

## Features

- **Natural Language Input** - Type tasks in plain English with deadlines, priorities, and time estimates
- **Smart Scheduling** - AI automatically schedules tasks based on urgency, effort, and preferences
- **Google Calendar Sync** - Seamlessly integrates with your calendar to avoid conflicts
- **Priority-Based Preemption** - Higher priority tasks automatically replace lower priority ones
- **Work Hours Respect** - Honors your work schedule, lunch breaks, and buffer times

## Tech Stack

- **Frontend**: Next.js, React, TailwindCSS, shadcn/ui
- **Backend**: Next.js API Routes
- **Database**: Supabase (PostgreSQL)
- **Auth**: Supabase Auth with Google OAuth
- **AI**: Google Gemini API
- **Calendar**: Google Calendar API

## Getting Started

1. Clone the repository
2. Install dependencies: `npm install`
3. Copy `.env.example` to `.env` and fill in your credentials
4. Run the development server: `npm run dev`
5. Open [http://localhost:3000](http://localhost:3000)

## Environment Variables

See `.env.example` for required environment variables including:
- Supabase credentials
- Google OAuth credentials
- Gemini API key

## License

MIT
