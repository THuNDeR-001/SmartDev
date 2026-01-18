"use client";

import { useState } from "react";
import {
    Card,
    CardContent,
    CardFooter,
    CardHeader,
    CardTitle,
} from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { Badge } from "@/components/ui/badge";
import { CheckCircle, ChevronRight, MessageCircle } from "lucide-react";
import type { ClarifyingQuestion, ParsedTask } from "@/lib/types";

interface ClarificationFlowProps {
    questions: ClarifyingQuestion[];
    tasks: ParsedTask[];
    onComplete: (updatedTasks: ParsedTask[]) => void;
    onSkip: () => void;
}

export function ClarificationFlow({
    questions,
    tasks,
    onComplete,
    onSkip,
}: ClarificationFlowProps) {
    const [currentIndex, setCurrentIndex] = useState(0);
    const [answers, setAnswers] = useState<Record<string, string | number>>({});
    const [updatedTasks, setUpdatedTasks] = useState<ParsedTask[]>([...tasks]);

    if (questions.length === 0) {
        return null;
    }

    const currentQuestion = questions[currentIndex];
    const isLastQuestion = currentIndex === questions.length - 1;
    const progress = ((currentIndex + 1) / questions.length) * 100;

    const handleAnswer = (value: string | number) => {
        setAnswers((prev) => ({ ...prev, [currentQuestion.id]: value }));

        const newTasks = [...updatedTasks];
        const taskIndex = currentQuestion.taskIndex;
        if (taskIndex >= 0 && taskIndex < newTasks.length) {
            const field = currentQuestion.field as keyof ParsedTask;

            let parsedValue: unknown = value;
            if (field === "effortMinutes") {
                
                const str = String(value).toLowerCase();
                if (str.includes("hour")) {
                    const hours = parseFloat(str);
                    parsedValue = hours * 60;
                } else if (str.includes("min")) {
                    parsedValue = parseFloat(str);
                } else {
                    parsedValue = parseInt(String(value), 10);
                }
            } else if (field === "priority") {
                parsedValue = parseInt(String(value), 10);
            } else if (field === "splittable") {
                parsedValue = value === "true" || value === "yes";
            }

            newTasks[taskIndex] = { ...newTasks[taskIndex], [field]: parsedValue };
        }
        setUpdatedTasks(newTasks);
    };

    const handleNext = () => {
        if (isLastQuestion) {
            onComplete(updatedTasks);
        } else {
            setCurrentIndex((prev) => prev + 1);
        }
    };

    const renderInput = () => {
        const question = currentQuestion;
        const currentValue = answers[question.id] || question.defaultValue || "";

        switch (question.type) {
            case "select":
                return (
                    <Select
                        value={String(currentValue)}
                        onValueChange={(v) => handleAnswer(v)}
                    >
                        <SelectTrigger className="w-full">
                            <SelectValue placeholder="Select an option" />
                        </SelectTrigger>
                        <SelectContent>
                            {question.options?.map((option) => (
                                <SelectItem key={option} value={option}>
                                    {option}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                );

            case "duration":
                return (
                    <div className="flex gap-2 flex-wrap">
                        {question.options?.map((option) => (
                            <Button
                                key={option}
                                variant={currentValue === option ? "default" : "outline"}
                                size="sm"
                                onClick={() => handleAnswer(option)}
                            >
                                {option}
                            </Button>
                        ))}
                        <div className="flex items-center gap-2 w-full mt-2">
                            <Input
                                type="number"
                                placeholder="Or enter minutes"
                                value={typeof currentValue === "number" ? currentValue : ""}
                                onChange={(e) => handleAnswer(parseInt(e.target.value) || 0)}
                                className="w-32"
                            />
                            <span className="text-sm text-muted-foreground">minutes</span>
                        </div>
                    </div>
                );

            case "datetime":
                return (
                    <Input
                        type="datetime-local"
                        value={String(currentValue)}
                        onChange={(e) => handleAnswer(e.target.value)}
                    />
                );

            case "number":
                return (
                    <Input
                        type="number"
                        value={String(currentValue)}
                        onChange={(e) => handleAnswer(parseInt(e.target.value) || 0)}
                    />
                );

            default:
                return (
                    <Input
                        type="text"
                        value={String(currentValue)}
                        onChange={(e) => handleAnswer(e.target.value)}
                        placeholder="Type your answer..."
                    />
                );
        }
    };

    return (
        <Card className="border-primary/50 bg-primary/5">
            <CardHeader className="pb-2 sm:pb-3 px-4 sm:px-6">
                <div className="flex justify-between items-center">
                    <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                        <MessageCircle className="h-4 w-4 sm:h-5 sm:w-5 text-primary" />
                        Quick Questions
                    </CardTitle>
                    <Badge variant="secondary" className="text-xs">
                        {currentIndex + 1} of {questions.length}
                    </Badge>
                </div>
                <div className="w-full bg-muted rounded-full h-1.5 sm:h-2 mt-3 sm:mt-4">
                    <div
                        className="bg-primary h-1.5 sm:h-2 rounded-full transition-all duration-300"
                        style={{ width: `${progress}%` }}
                    />
                </div>
            </CardHeader>
            <CardContent className="space-y-3 sm:space-y-4 px-4 sm:px-6">
                <div className="space-y-1 sm:space-y-2">
                    <Label className="text-sm sm:text-base">
                        For: <span className="font-semibold">{currentQuestion.taskTitle}</span>
                    </Label>
                    <p className="text-base sm:text-lg">{currentQuestion.question}</p>
                </div>
                {renderInput()}
            </CardContent>
            <CardFooter className="flex flex-col sm:flex-row justify-between gap-3 sm:gap-0 px-4 sm:px-6">
                <Button variant="ghost" onClick={onSkip} size="sm" className="order-2 sm:order-1">
                    Skip All
                </Button>
                <div className="flex gap-2 w-full sm:w-auto order-1 sm:order-2">
                    {currentIndex > 0 && (
                        <Button
                            variant="outline"
                            onClick={() => setCurrentIndex((prev) => prev - 1)}
                            size="sm"
                            className="flex-1 sm:flex-none"
                        >
                            Back
                        </Button>
                    )}
                    <Button
                        onClick={handleNext}
                        disabled={!answers[currentQuestion.id] && !currentQuestion.defaultValue}
                        size="sm"
                        className="flex-1 sm:flex-none"
                    >
                        {isLastQuestion ? (
                            <>
                                <CheckCircle className="mr-2 h-4 w-4" />
                                Done
                            </>
                        ) : (
                            <>
                                Next
                                <ChevronRight className="ml-2 h-4 w-4" />
                            </>
                        )}
                    </Button>
                </div>
            </CardFooter>
        </Card>
    );
}
