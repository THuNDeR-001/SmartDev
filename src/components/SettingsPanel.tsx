"use client";

import { useState, useEffect } from "react";
import {
    Card,
    CardContent,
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
import { Separator } from "@/components/ui/separator";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Settings, Save, Loader2, CheckCircle2 } from "lucide-react";
import type { UserPreferences } from "@/lib/types";

interface SettingsPanelProps {
    onSettingsChange?: (settings: UserPreferences) => void;
}

const timezones = [
    "UTC",
    "America/New_York",
    "America/Chicago",
    "America/Denver",
    "America/Los_Angeles",
    "America/Toronto",
    "America/Vancouver",
    "America/Sao_Paulo",
    "Europe/London",
    "Europe/Paris",
    "Europe/Berlin",
    "Europe/Amsterdam",
    "Europe/Moscow",
    "Asia/Tokyo",
    "Asia/Shanghai",
    "Asia/Hong_Kong",
    "Asia/Singapore",
    "Asia/Kolkata",
    "Asia/Dubai",
    "Australia/Sydney",
    "Australia/Melbourne",
    "Pacific/Auckland",
];

export function SettingsPanel({ onSettingsChange }: SettingsPanelProps) {
    const [settings, setSettings] = useState<UserPreferences>({
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        workHoursStart: "09:30",
        workHoursEnd: "18:30",
        lunchStart: "13:00",
        lunchEnd: "14:00",
        breakDurationMins: 10,
        breakAfterMins: 60,
        bufferMins: 5,
    });
    const [saving, setSaving] = useState(false);
    const [loaded, setLoaded] = useState(false);
    const [saveSuccess, setSaveSuccess] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        fetchSettings();
    }, []);

    useEffect(() => {
        if (saveSuccess) {
            const timer = setTimeout(() => setSaveSuccess(false), 3000);
            return () => clearTimeout(timer);
        }
    }, [saveSuccess]);

    const fetchSettings = async () => {
        try {
            const response = await fetch("/api/user/settings");
            if (response.ok) {
                const data = await response.json();
                if (data.settings) {
                    setSettings(data.settings);
                }
            }
        } catch (error) {
            console.error("Failed to fetch settings:", error);
        } finally {
            setLoaded(true);
        }
    };

    const handleSave = async () => {
        setSaving(true);
        setError(null);
        try {
            const response = await fetch("/api/user/settings", {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify(settings),
            });

            if (response.ok) {
                onSettingsChange?.(settings);
                setSaveSuccess(true);
            } else {
                const data = await response.json();
                setError(data.error || "Failed to save settings");
            }
        } catch (error) {
            console.error("Failed to save settings:", error);
            setError("Failed to save settings. Please try again.");
        } finally {
            setSaving(false);
        }
    };

    const updateSetting = <K extends keyof UserPreferences>(
        key: K,
        value: UserPreferences[K]
    ) => {
        setSettings((prev) => ({ ...prev, [key]: value }));
    };

    return (
        <Card>
            <CardHeader className="pb-3 sm:pb-4 px-4 sm:px-6">
                <CardTitle className="flex items-center gap-2 text-base sm:text-lg">
                    <Settings className="h-4 w-4 sm:h-5 sm:w-5" />
                    Schedule Preferences
                </CardTitle>
            </CardHeader>
            <CardContent className="space-y-4 sm:space-y-6 px-4 sm:px-6">
                <div className="space-y-2">
                    <Label className="text-sm">Timezone</Label>
                    <Select
                        value={settings.timezone}
                        onValueChange={(v) => updateSetting("timezone", v)}
                    >
                        <SelectTrigger className="text-sm">
                            <SelectValue />
                        </SelectTrigger>
                        <SelectContent>
                            {timezones.map((tz) => (
                                <SelectItem key={tz} value={tz}>
                                    {tz}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>
                </div>

                <Separator />

                <div className="space-y-2 sm:space-y-3">
                    <Label className="text-sm font-medium">Work Hours</Label>
                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Start</Label>
                            <Input
                                type="time"
                                value={settings.workHoursStart}
                                onChange={(e) => updateSetting("workHoursStart", e.target.value)}
                                className="text-sm"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">End</Label>
                            <Input
                                type="time"
                                value={settings.workHoursEnd}
                                onChange={(e) => updateSetting("workHoursEnd", e.target.value)}
                                className="text-sm"
                            />
                        </div>
                    </div>
                </div>

                <div className="space-y-2 sm:space-y-3">
                    <Label className="text-sm font-medium">Lunch Break</Label>
                    <div className="grid grid-cols-2 gap-3 sm:gap-4">
                        <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">Start</Label>
                            <Input
                                type="time"
                                value={settings.lunchStart}
                                onChange={(e) => updateSetting("lunchStart", e.target.value)}
                                className="text-sm"
                            />
                        </div>
                        <div className="space-y-1">
                            <Label className="text-xs text-muted-foreground">End</Label>
                            <Input
                                type="time"
                                value={settings.lunchEnd}
                                onChange={(e) => updateSetting("lunchEnd", e.target.value)}
                                className="text-sm"
                            />
                        </div>
                    </div>
                </div>

                <Separator />

                <div className="space-y-3 sm:space-y-4">
                    <div className="space-y-1 sm:space-y-2">
                        <Label className="text-sm">Break Duration (minutes)</Label>
                        <Input
                            type="number"
                            value={settings.breakDurationMins}
                            onChange={(e) =>
                                updateSetting("breakDurationMins", parseInt(e.target.value) || 10)
                            }
                            min={5}
                            max={30}
                            className="text-sm"
                        />
                    </div>
                    <div className="space-y-1 sm:space-y-2">
                        <Label className="text-sm">Break After (minutes of work)</Label>
                        <Input
                            type="number"
                            value={settings.breakAfterMins}
                            onChange={(e) =>
                                updateSetting("breakAfterMins", parseInt(e.target.value) || 60)
                            }
                            min={30}
                            max={120}
                            className="text-sm"
                        />
                    </div>
                    <div className="space-y-1 sm:space-y-2">
                        <Label className="text-sm">Buffer Between Tasks (minutes)</Label>
                        <Input
                            type="number"
                            value={settings.bufferMins}
                            onChange={(e) =>
                                updateSetting("bufferMins", parseInt(e.target.value) || 5)
                            }
                            min={0}
                            max={30}
                            className="text-sm"
                        />
                    </div>
                </div>

                {saveSuccess && (
                    <Alert className="border-green-500 bg-green-500/10">
                        <CheckCircle2 className="h-4 w-4 text-green-500" />
                        <AlertDescription className="text-green-700">
                            Settings saved successfully!
                        </AlertDescription>
                    </Alert>
                )}

                {error && (
                    <Alert variant="destructive">
                        <AlertDescription>{error}</AlertDescription>
                    </Alert>
                )}

                <Button onClick={handleSave} disabled={saving} className="w-full" size="sm">
                    {saving ? (
                        <>
                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                            Saving...
                        </>
                    ) : (
                        <>
                            <Save className="mr-2 h-4 w-4" />
                            Save Preferences
                        </>
                    )}
                </Button>
            </CardContent>
        </Card>
    );
}
