import React, { useState } from "react";
import {
  Bell,
  Brain,
  Mail,
  MessageSquare,
  Mic,
  Phone,
  Plus,
  Trash2,
  UserPlus,
  Volume2,
} from "lucide-react";
import type {
  ContactEntry,
  PreferredLanguage,
  ProactiveSettings,
  ReminderItem,
} from "../types/aaiyra";

interface MemoryCallsPanelProps {
  memories: string[];
  language: PreferredLanguage;
  contacts: ContactEntry[];
  reminders: ReminderItem[];
  proactive: ProactiveSettings;
  voiceName: string;
  availableVoices: Array<{ id: string; display_name: string; gender?: string; description?: string }>;
  audioInputDevices: MediaDeviceInfo[];
  selectedMicId: string;
  volume: number;
  onAddMemory: (fact: string) => void;
  onDeleteMemory: (index: number) => void;
  onClearHistory: () => void;
  onChangeLanguage: (lang: PreferredLanguage) => void;
  onAddContact: (contact: Omit<ContactEntry, "id">) => void;
  onDeleteContact: (id: string) => void;
  onTriggerCall: (contact: ContactEntry) => void;
  onTriggerWhatsApp: (contact: ContactEntry, message: string) => void;
  onTriggerGmail: (email: string, subject: string, body: string) => void;
  onAddReminder: (title: string, minutesFromNow: number) => void;
  onDeleteReminder: (id: string) => void;
  onUpdateProactive: (next: ProactiveSettings) => void;
  onChangeVoice: (voiceId: string) => void;
  onSelectMic: (deviceId: string) => void;
  onChangeVolume: (vol: number) => void;
  onTestProactiveGreeting: () => void;
}

export const MemoryCallsPanel: React.FC<MemoryCallsPanelProps> = ({
  memories,
  language,
  contacts,
  reminders,
  proactive,
  voiceName,
  availableVoices,
  audioInputDevices,
  selectedMicId,
  volume,
  onAddMemory,
  onDeleteMemory,
  onClearHistory,
  onChangeLanguage,
  onAddContact,
  onDeleteContact,
  onTriggerCall,
  onTriggerWhatsApp,
  onTriggerGmail,
  onAddReminder,
  onDeleteReminder,
  onUpdateProactive,
  onChangeVoice,
  onSelectMic,
  onChangeVolume,
  onTestProactiveGreeting,
}) => {
  const [newMemory, setNewMemory] = useState("");
  const [contactName, setContactName] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [draftMessage, setDraftMessage] = useState("Hey, checking in!");
  const [reminderTitle, setReminderTitle] = useState("");
  const [reminderMins, setReminderMins] = useState(5);

  const handleSaveMemory = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newMemory.trim()) return;
    onAddMemory(newMemory.trim());
    setNewMemory("");
  };

  const handleSaveContact = (e: React.FormEvent) => {
    e.preventDefault();
    if (!contactName.trim() || !contactPhone.trim()) return;
    onAddContact({
      name: contactName.trim(),
      phone: contactPhone.trim(),
      email: contactEmail.trim() || undefined,
    });
    setContactName("");
    setContactPhone("");
    setContactEmail("");
  };

  const handleCreateReminder = (e: React.FormEvent) => {
    e.preventDefault();
    if (!reminderTitle.trim()) return;
    onAddReminder(reminderTitle.trim(), Math.max(1, Number(reminderMins) || 1));
    setReminderTitle("");
  };

  return (
    <div className="space-y-6">
      {/* Voice, Language & Proactive Settings */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 space-y-5">
          <div className="flex items-center gap-2">
            <Volume2 className="h-4 w-4 text-violet-400" />
            <h2 className="text-lg font-semibold text-white">Voice &amp; Language Controls</h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Preferred Language
              </label>
              <select
                value={language}
                onChange={(e) => onChangeLanguage(e.target.value as PreferredLanguage)}
                className="w-full rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              >
                <option value="auto">Auto (English / Hindi / Hinglish)</option>
                <option value="en">English</option>
                <option value="hi">Hindi</option>
                <option value="hinglish">Hinglish</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-400 mb-1.5">
                Aaiyra Voice Persona
              </label>
              <select
                value={voiceName}
                onChange={(e) => onChangeVoice(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-sm text-slate-100 focus:border-violet-500 focus:outline-none"
              >
                {availableVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.display_name} ({v.gender || "preset"})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-400 mb-1.5">
              <span className="inline-flex items-center gap-1.5">
                <Mic className="h-3.5 w-3.5" /> Microphone Input Device
              </span>
            </label>
            <select
              value={selectedMicId}
              onChange={(e) => onSelectMic(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
            >
              <option value="">System Default Microphone</option>
              {audioInputDevices.map((d, i) => (
                <option key={d.deviceId || i} value={d.deviceId}>
                  {d.label || `Microphone ${i + 1}`}
                </option>
              ))}
            </select>
          </div>

          <div>
            <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
              <span>Speaker Output Volume</span>
              <span className="font-mono text-slate-200">{Math.round(volume * 100)}%</span>
            </div>
            <input
              type="range"
              min={0}
              max={1}
              step={0.05}
              value={volume}
              onChange={(e) => onChangeVolume(Number(e.target.value))}
              className="w-full accent-violet-500"
            />
          </div>
        </div>

        {/* Proactive Mode & Wake Word */}
        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Bell className="h-4 w-4 text-sky-400" />
              <h2 className="text-lg font-semibold text-white">Proactive Voice &amp; Wake Word</h2>
            </div>
            <button
              type="button"
              onClick={onTestProactiveGreeting}
              className="rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-white/5 whitespace-nowrap shrink-0"
            >
              Test Greeting
            </button>
          </div>

          <div className="space-y-3 text-sm">
            <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080E] px-4 py-2.5 cursor-pointer">
              <div>
                <p className="font-medium text-white">Proactive Mode</p>
                <p className="text-xs text-slate-400">
                  Allow Aaiyra to initiate approved reminders and battery alerts
                </p>
              </div>
              <input
                type="checkbox"
                checked={proactive.proactiveMode}
                onChange={(e) =>
                  onUpdateProactive({ ...proactive, proactiveMode: e.target.checked })
                }
                className="h-4 w-4 accent-violet-500"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080E] px-4 py-2.5 cursor-pointer">
              <div>
                <p className="font-medium text-white">Voice Announcements</p>
                <p className="text-xs text-slate-400">Speak proactive notifications aloud</p>
              </div>
              <input
                type="checkbox"
                checked={proactive.voiceAnnouncements}
                onChange={(e) =>
                  onUpdateProactive({ ...proactive, voiceAnnouncements: e.target.checked })
                }
                className="h-4 w-4 accent-violet-500"
              />
            </label>

            <label className="flex items-center justify-between rounded-lg border border-white/10 bg-[#06080E] px-4 py-2.5 cursor-pointer">
              <div>
                <p className="font-medium text-white">Wake Word (&ldquo;Aaiyra&rdquo;)</p>
                <p className="text-xs text-slate-400">
                  Uses browser speech recognition locally without streaming idle audio
                </p>
              </div>
              <input
                type="checkbox"
                checked={proactive.wakeWordEnabled}
                onChange={(e) =>
                  onUpdateProactive({ ...proactive, wakeWordEnabled: e.target.checked })
                }
                className="h-4 w-4 accent-violet-500"
              />
            </label>

            <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#06080E] px-4 py-2.5">
              <label className="flex items-center gap-2 text-xs text-slate-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={proactive.quietHoursEnabled}
                  onChange={(e) =>
                    onUpdateProactive({ ...proactive, quietHoursEnabled: e.target.checked })
                  }
                  className="accent-violet-500"
                />
                Quiet Hours
              </label>
              <div className="flex items-center gap-2 text-xs font-mono">
                <input
                  type="time"
                  value={proactive.quietStart}
                  onChange={(e) =>
                    onUpdateProactive({ ...proactive, quietStart: e.target.value })
                  }
                  className="rounded border border-white/10 bg-[#0C101B] px-2 py-1 text-slate-200"
                />
                <span className="text-slate-500">to</span>
                <input
                  type="time"
                  value={proactive.quietEnd}
                  onChange={(e) =>
                    onUpdateProactive({ ...proactive, quietEnd: e.target.value })
                  }
                  className="rounded border border-white/10 bg-[#0C101B] px-2 py-1 text-slate-200"
                />
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Memory & Reminders */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Brain className="h-4 w-4 text-violet-400" />
              <h3 className="text-base font-semibold text-white">
                User-Controlled Memory ({memories.length})
              </h3>
            </div>
            <button
              type="button"
              onClick={onClearHistory}
              className="text-xs text-rose-400 hover:text-rose-300"
            >
              Clear Chat History
            </button>
          </div>

          <form onSubmit={handleSaveMemory} className="flex gap-2">
            <input
              type="text"
              placeholder="Add preference or context (e.g. I trade NIFTY options at 9:15 AM)..."
              value={newMemory}
              onChange={(e) => setNewMemory(e.target.value)}
              className="flex-1 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" /> Save
            </button>
          </form>

          {memories.length === 0 ? (
            <p className="text-xs text-slate-500">
              No personal memory notes saved yet. Add facts you want Aaiyra to remember across sessions.
            </p>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-2">
              {memories.map((fact, idx) => (
                <div
                  key={`${fact}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs"
                >
                  <span className="text-slate-200">{fact}</span>
                  <button
                    type="button"
                    onClick={() => onDeleteMemory(idx)}
                    aria-label="Delete memory"
                    className="text-slate-500 hover:text-rose-400 shrink-0"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Reminders */}
        <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 space-y-4">
          <h3 className="text-base font-semibold text-white">Scheduled Reminders</h3>
          <form onSubmit={handleCreateReminder} className="flex flex-wrap gap-2">
            <input
              type="text"
              placeholder="Reminder title..."
              value={reminderTitle}
              onChange={(e) => setReminderTitle(e.target.value)}
              className="flex-1 min-w-[160px] rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
            />
            <input
              type="number"
              min={1}
              max={1440}
              value={reminderMins}
              onChange={(e) => setReminderMins(Number(e.target.value))}
              className="w-20 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs font-mono text-slate-200 focus:border-violet-500 focus:outline-none"
            />
            <span className="self-center text-xs text-slate-400">min</span>
            <button
              type="submit"
              className="inline-flex items-center gap-1 rounded-lg bg-sky-600 px-3 py-2 text-xs font-medium text-white hover:bg-sky-500 whitespace-nowrap shrink-0"
            >
              <Plus className="h-3.5 w-3.5" /> Schedule
            </button>
          </form>

          {reminders.length === 0 ? (
            <p className="text-xs text-slate-500">No upcoming reminders scheduled.</p>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-2">
              {reminders.map((r) => (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs"
                >
                  <div>
                    <p className="text-slate-200 font-medium">{r.title}</p>
                    <p className="font-mono text-slate-500">
                      {new Date(r.triggerAt).toLocaleTimeString()} ·{" "}
                      {r.triggered ? "Triggered" : "Scheduled"}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => onDeleteReminder(r.id)}
                    aria-label="Delete reminder"
                    className="text-slate-500 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Contacts, Calling & Messaging */}
      <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 space-y-4">
        <div>
          <h3 className="text-base font-semibold text-white">
            Authorized Contacts, Calling &amp; Messaging Bridge
          </h3>
          <p className="text-xs text-slate-400 mt-0.5">
            All calls, WhatsApp drafts, and emails require Prince&rsquo;s confirmation before launching the dialer or composer.
          </p>
        </div>

        <form onSubmit={handleSaveContact} className="grid grid-cols-1 gap-2 sm:grid-cols-4">
          <input
            type="text"
            placeholder="Contact name"
            value={contactName}
            onChange={(e) => setContactName(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
          />
          <input
            type="tel"
            placeholder="Phone (+91...)"
            value={contactPhone}
            onChange={(e) => setContactPhone(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs font-mono text-slate-200 focus:border-violet-500 focus:outline-none"
          />
          <input
            type="email"
            placeholder="Email (optional)"
            value={contactEmail}
            onChange={(e) => setContactEmail(e.target.value)}
            className="rounded-lg border border-white/10 bg-[#06080E] px-3 py-2 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-violet-600 px-3 py-2 text-xs font-medium text-white hover:bg-violet-500 whitespace-nowrap shrink-0"
          >
            <UserPlus className="h-3.5 w-3.5" /> Add Contact
          </button>
        </form>

        <div className="flex items-center gap-2">
          <span className="text-xs text-slate-400 shrink-0">Quick draft message:</span>
          <input
            type="text"
            value={draftMessage}
            onChange={(e) => setDraftMessage(e.target.value)}
            className="flex-1 rounded-lg border border-white/10 bg-[#06080E] px-3 py-1.5 text-xs text-slate-200 focus:border-violet-500 focus:outline-none"
          />
        </div>

        {contacts.length === 0 ? (
          <p className="text-xs text-slate-500">
            No contacts added yet. Add contacts here so Aaiyra can prepare calls or WhatsApp drafts on command.
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {contacts.map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#06080E] px-3.5 py-2.5"
              >
                <div className="min-w-0">
                  <p className="text-sm font-medium text-white truncate">{c.name}</p>
                  <p className="text-xs font-mono text-slate-400 truncate">
                    {c.phone} {c.email ? `· ${c.email}` : ""}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => onTriggerCall(c)}
                    title="Request Call"
                    className="rounded-md bg-emerald-600/20 p-1.5 text-emerald-300 hover:bg-emerald-600 hover:text-white transition-colors"
                  >
                    <Phone className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onTriggerWhatsApp(c, draftMessage)}
                    title="Prepare WhatsApp"
                    className="rounded-md bg-sky-600/20 p-1.5 text-sky-300 hover:bg-sky-600 hover:text-white transition-colors"
                  >
                    <MessageSquare className="h-3.5 w-3.5" />
                  </button>
                  {c.email && (
                    <button
                      type="button"
                      onClick={() => onTriggerGmail(c.email!, "Message from Prince", draftMessage)}
                      title="Prepare Email"
                      className="rounded-md bg-violet-600/20 p-1.5 text-violet-300 hover:bg-violet-600 hover:text-white transition-colors"
                    >
                      <Mail className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => onDeleteContact(c.id)}
                    title="Remove Contact"
                    className="rounded-md bg-white/5 p-1.5 text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* About & Developer Credit */}
      <div className="rounded-xl border border-white/10 bg-[#0C101B] p-6 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-semibold text-white">About Aaiyra AI</h3>
          <p className="text-xs text-slate-400 mt-1">
            Personal Voice &amp; Operating Assistant built exclusively for Prince · Multi-platform architecture (Web + Windows Companion + Android Compose).
          </p>
        </div>
        <p className="text-xs font-medium text-slate-300">Made by Sudhanshu</p>
      </div>
    </div>
  );
};
