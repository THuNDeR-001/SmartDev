"use client";

import { useAuth } from "@/components/AuthProvider";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  Calendar,
  Brain,
  Clock,
  Sparkles,
  ArrowRight,
  Zap,
} from "lucide-react";
import Link from "next/link";
import dynamic from "next/dynamic";

const Hyperspeed = dynamic(() => import("@/components/Hyperspeed"), {
  ssr: false,
  loading: () => <div className="absolute inset-0 bg-black" />,
});

export default function Home() {
  const { user, loading, signInWithGoogle } = useAuth();

  const features = [
    {
      icon: <Brain className="h-8 w-8" />,
      title: "Natural Language Input",
      description:
        "Just type your tasks in plain English. Our AI understands deadlines, priorities, and dependencies.",
    },
    {
      icon: <Sparkles className="h-8 w-8" />,
      title: "Smart Scheduling",
      description:
        "Automatically schedules tasks based on urgency, effort, and your work preferences.",
    },
    {
      icon: <Calendar className="h-8 w-8" />,
      title: "Google Calendar Sync",
      description:
        "Seamlessly integrates with your Google Calendar. No double-booking, ever.",
    },
    {
      icon: <Clock className="h-8 w-8" />,
      title: "Respects Your Time",
      description:
        "Honors your work hours, lunch breaks, and automatically adds buffers between tasks.",
    },
  ];

  return (
    <div className="flex flex-col items-center">
      <section className="relative w-screen min-h-screen flex flex-col items-center justify-center text-center overflow-hidden -mx-4 sm:-mx-6 lg:-mx-8">
        <div className="absolute inset-0 z-0">
          <Hyperspeed />
        </div>

        <div className="absolute inset-0 z-10 bg-gradient-to-b from-background/80 via-background/50 to-background" />

        <div className="relative z-20 w-full max-w-4xl mx-auto px-4 md:px-6 py-20">
          <div className="flex flex-col items-center space-y-6 sm:space-y-8">
            <div className="inline-flex items-center rounded-full bg-primary/20 backdrop-blur-sm border border-primary/30 px-4 py-2 text-sm text-primary">
              <Zap className="mr-2 h-4 w-4 animate-pulse" />
              AI-Powered Task Scheduling
            </div>
            <h1 className="text-4xl sm:text-5xl md:text-6xl lg:text-7xl xl:text-8xl font-bold tracking-tighter">
              Plan Your Day,
              <br />
              <span className="bg-gradient-to-r from-primary via-purple-500 to-cyan-500 bg-clip-text text-transparent">
                Intelligently
              </span>
            </h1>
            <p className="max-w-[700px] text-lg sm:text-xl text-muted-foreground md:text-2xl px-4">
              Just tell us what you need to do. SmartDay Planner uses AI to understand
              your tasks and automatically schedules them into your calendar.
            </p>
            <div className="flex flex-col sm:flex-row gap-4 pt-4">
              {loading ? (
                <div className="h-14 w-52 animate-pulse rounded-xl bg-muted" />
              ) : user ? (
                <Link href="/dashboard">
                  <Button size="lg" className="text-lg h-14 px-10 rounded-xl bg-gradient-to-r from-primary to-purple-600 hover:from-primary/90 hover:to-purple-600/90 shadow-lg shadow-primary/25">
                    Go to Dashboard
                    <ArrowRight className="ml-2 h-5 w-5" />
                  </Button>
                </Link>
              ) : (
                <Button
                  size="lg"
                  className="text-lg h-14 px-10 rounded-xl bg-gradient-to-r from-primary to-purple-600 hover:from-primary/90 hover:to-purple-600/90 shadow-lg shadow-primary/25"
                  onClick={() => signInWithGoogle()}
                >
                  Get Started Free
                  <ArrowRight className="ml-2 h-5 w-5" />
                </Button>
              )}
            </div>

            <div className="absolute bottom-8 left-1/2 -translate-x-1/2 animate-bounce">
              <div className="w-6 h-10 rounded-full border-2 border-muted-foreground/30 flex justify-center pt-2">
                <div className="w-1 h-3 bg-muted-foreground/50 rounded-full" />
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="w-full py-16 sm:py-20 md:py-28 bg-gradient-to-b from-background to-muted/30">
        <div className="w-full max-w-7xl mx-auto px-4 md:px-6 lg:px-8">
          <div className="text-center mb-12 sm:mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight md:text-5xl bg-gradient-to-r from-foreground to-foreground/70 bg-clip-text">
              Smart Features for Busy People
            </h2>
            <p className="mt-4 sm:mt-6 text-base sm:text-lg text-muted-foreground max-w-2xl mx-auto">
              Everything you need to take control of your schedule.
            </p>
          </div>
          <div className="grid gap-6 sm:gap-8 grid-cols-1 sm:grid-cols-2 lg:grid-cols-4">
            {features.map((feature, i) => (
              <Card
                key={i}
                className="relative overflow-hidden border border-border/50 bg-card/50 backdrop-blur-sm hover:border-primary/50 hover:bg-card/80 transition-all duration-300 group"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-primary/5 to-transparent opacity-0 group-hover:opacity-100 transition-opacity" />
                <CardHeader className="pb-3 sm:pb-4 relative">
                  <div className="text-primary mb-3 p-3 bg-primary/10 rounded-xl w-fit group-hover:scale-110 transition-transform">
                    {feature.icon}
                  </div>
                  <CardTitle className="text-xl sm:text-2xl">{feature.title}</CardTitle>
                </CardHeader>
                <CardContent className="relative">
                  <p className="text-sm sm:text-base text-muted-foreground leading-relaxed">{feature.description}</p>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </section>

      <section className="w-full py-16 sm:py-20 md:py-28">
        <div className="w-full max-w-4xl mx-auto px-4 md:px-6">
          <div className="text-center mb-12 sm:mb-16">
            <h2 className="text-3xl sm:text-4xl font-bold tracking-tight md:text-5xl">
              How It Works
            </h2>
            <p className="mt-4 text-muted-foreground">
              Four simple steps to a perfectly planned day
            </p>
          </div>
          <div className="space-y-8 sm:space-y-12">
            {[
              {
                step: "1",
                title: "Enter your tasks",
                description:
                  'Type tasks naturally: "Finish report by Friday, about 3 hours, high priority"',
              },
              {
                step: "2",
                title: "Answer quick questions",
                description:
                  "We'll ask only what's needed: effort, deadline, preferred time.",
              },
              {
                step: "3",
                title: "Review your schedule",
                description:
                  "See a smart schedule that respects your constraints and priorities.",
              },
              {
                step: "4",
                title: "Sync to Google Calendar",
                description:
                  "One click to add all tasks to your calendar. Done!",
              },
            ].map((item, i) => (
              <div
                key={item.step}
                className={`flex items-start gap-4 sm:gap-6 ${i % 2 === 1 ? 'sm:flex-row-reverse sm:text-right' : ''}`}
              >
                <div className="flex h-12 w-12 sm:h-14 sm:w-14 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-primary to-purple-600 text-primary-foreground font-bold text-lg sm:text-xl shadow-lg shadow-primary/25">
                  {item.step}
                </div>
                <div className="pt-1 sm:pt-2">
                  <h3 className="text-xl sm:text-2xl font-semibold mb-2">{item.title}</h3>
                  <p className="text-base sm:text-lg text-muted-foreground">{item.description}</p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="w-screen py-16 sm:py-20 md:py-28 relative overflow-hidden -mx-4 sm:-mx-6 lg:-mx-8">
        <div className="absolute inset-0 bg-gradient-to-r from-primary via-purple-600 to-cyan-600" />
        <div className="absolute inset-0 bg-[url('data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNjAiIGhlaWdodD0iNjAiIHZpZXdCb3g9IjAgMCA2MCA2MCIgeG1sbnM9Imh0dHA6Ly93d3cudzMub3JnLzIwMDAvc3ZnIj48ZyBmaWxsPSJub25lIiBmaWxsLXJ1bGU9ImV2ZW5vZGQiPjxnIGZpbGw9IiNmZmYiIGZpbGwtb3BhY2l0eT0iMC4xIj48Y2lyY2xlIGN4PSIzMCIgY3k9IjMwIiByPSIyIi8+PC9nPjwvZz48L3N2Zz4=')] opacity-30" />
        <div className="relative z-10 w-full text-center text-white px-4 md:px-6">
          <h2 className="text-3xl sm:text-4xl font-bold tracking-tight md:text-5xl mb-4 sm:mb-6">
            Ready to take control of your day?
          </h2>
          <p className="text-lg sm:text-xl opacity-90 mb-8 sm:mb-10 max-w-2xl mx-auto">
            Join thousands of professionals who plan smarter with SmartDay.
          </p>
          {user ? (
            <Link href="/dashboard">
              <Button
                size="lg"
                variant="secondary"
                className="text-lg h-14 px-10 rounded-xl shadow-lg"
              >
                Open Dashboard
                <ArrowRight className="ml-2 h-5 w-5" />
              </Button>
            </Link>
          ) : (
            <Button
              size="lg"
              variant="secondary"
              className="text-lg h-14 px-10 rounded-xl shadow-lg"
              onClick={() => signInWithGoogle()}
            >
              Sign Up with Google
              <ArrowRight className="ml-2 h-5 w-5" />
            </Button>
          )}
        </div>
      </section>
    </div>
  );
}
