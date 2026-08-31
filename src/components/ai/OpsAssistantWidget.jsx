"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import api from "@/lib/axios";
import { useUI } from "@/context/UIContext";
import { useToast } from "@/context/ToastContext";
import { cn } from "@/lib/cn";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import { ToolResultCard, ConfirmationPromptCard } from "@/components/ai/OpsResultCards";
import { FormattedMessageText } from "@/components/ai/FormattedMessageText";
import { SendIcon, CloseIcon, SparklesIcon, CheckCircleIcon } from "@/components/layout/icons";

const GREETING = {
  id: "greeting",
  role: "assistant",
  text: "Hi! Ask me about orders, deliveries, customers, or revenue — or ask me to create an order, assign a delivery, or update a status.",
};

const SUGGESTED_PROMPTS = [
  "Show pending orders",
  "What's today's revenue?",
  "Show active deliveries",
  "Who is my top delivery boy?",
  "Find delayed deliveries",
];

function summarizeToolCall(toolCall) {
  const count = (arr) => (Array.isArray(arr) ? arr.length : 0);
  const plural = (n) => (n === 1 ? "" : "s");
  const data = toolCall.data;

  switch (toolCall.displayType) {
    case "orderList": {
      const n = count(data?.orders);
      return `Found ${n} order${plural(n)}`;
    }
    case "orderDetail":
      return data ? `Order ${data.orderNumber}` : "Order not found";
    case "customerList": {
      const n = count(data?.customers);
      return `Found ${n} customer${plural(n)}`;
    }
    case "customerDetail":
      return data ? data.name : "Customer not found";
    case "customerOrderHistory": {
      const n = count(data?.orders);
      return `Found ${n} previous order${plural(n)}`;
    }
    case "staffList": {
      const n = count(data?.deliveryExecutives);
      return `Found ${n} delivery staff member${plural(n)}`;
    }
    case "staffDetail":
      return data ? data.name : "Delivery staff not found";
    case "staffPerformance":
      return "Performance loaded";
    case "dashboard":
      return "Dashboard loaded";
    case "analytics":
      return "Analytics loaded";
    default:
      return "Done";
  }
}

function SuggestedPrompts({ onSelect, disabled }) {
  return (
    <div className="flex flex-wrap gap-1.5 px-1 pt-1">
      {SUGGESTED_PROMPTS.map((prompt) => (
        <button
          key={prompt}
          type="button"
          disabled={disabled}
          onClick={() => onSelect(prompt)}
          className="rounded-full border border-border bg-accent px-3 py-1.5 text-xs text-foreground transition-colors hover:bg-accent-strong disabled:cursor-not-allowed disabled:opacity-50"
        >
          {prompt}
        </button>
      ))}
    </div>
  );
}

function MessageBubble({ message, onConfirm, onCancel }) {
  if (message.role === "toolResult") {
    return (
      <div className="flex flex-col gap-1">
        <p className="flex items-center gap-1.5 text-xs text-muted">
          <CheckCircleIcon className="h-3.5 w-3.5 text-success" />
          {summarizeToolCall(message.toolCall)}
        </p>
        <ToolResultCard toolCall={message.toolCall} />
      </div>
    );
  }

  if (message.role === "confirm") {
    if (message.resolved) {
      return (
        <div className="self-start rounded-lg bg-accent px-3 py-2 text-xs text-muted">
          {message.decision === "cancel" ? "Action cancelled." : "Action confirmed."}
        </div>
      );
    }
    return (
      <ConfirmationPromptCard
        tool={message.pendingAction.tool}
        danger={message.pendingAction.danger}
        preview={message.pendingAction.preview}
        isLoading={message.resolving}
        onConfirm={() => onConfirm(message.id)}
        onCancel={() => onCancel(message.id)}
      />
    );
  }

  const isUser = message.role === "user";
  return (
    <div
      className={cn(
        "max-w-[85%] rounded-lg px-3 py-2 text-sm",
        isUser
          ? "self-end bg-primary text-primary-foreground"
          : "self-start bg-accent text-accent-foreground"
      )}
    >
      <FormattedMessageText text={message.text} />
    </div>
  );
}

/**
 * Floating conversational ops assistant for Business Owner/Manager users
 * (AppShell.jsx) — a parallel, broader-tool-set sibling to
 * OrderAssistantWidget.jsx (the CUSTOMER-only ordering widget), sharing its
 * open-close-via-UIContext wiring but posting to businesses/me/ai-assistant
 * instead. Unlike the customer widget, this one is session-based, not
 * stateless-history: opsAiAssistant.service.js runs on the Claude Agent SDK
 * and holds the conversation server-side, so the client only round-trips an
 * opaque `sessionId` (absent on the first message). Read tool results
 * render as cards inline; a mutating tool call comes back as `pendingAction`
 * instead of having already run, so it renders as a Confirm/Cancel prompt
 * that re-posts `{sessionId, confirmAction}` rather than a new free-text
 * message.
 */
export function OpsAssistantWidget() {
  const toast = useToast();
  const { isAiAssistantOpen: isOpen, closeAiAssistant, toggleAiAssistant } = useUI();
  const [messages, setMessages] = useState([GREETING]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const sessionIdRef = useRef(undefined);
  const nextIdRef = useRef(1);
  const messageListRef = useRef(null);

  useEffect(() => {
    const el = messageListRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [messages, isSending]);

  const appendMessage = useCallback((message) => {
    const id = nextIdRef.current++;
    setMessages((current) => [...current, { id, ...message }]);
    return id;
  }, []);

  const sendToAssistant = useCallback(
    async ({ message, confirmAction }) => {
      setIsSending(true);
      try {
        const { data } = await api.post("/businesses/me/ai-assistant", {
          ...(sessionIdRef.current ? { sessionId: sessionIdRef.current } : {}),
          ...(confirmAction ? { confirmAction } : { message }),
        });
        sessionIdRef.current = data.sessionId ?? sessionIdRef.current;
        (data.toolCalls ?? []).forEach((toolCall) => {
          appendMessage({ role: "toolResult", toolCall });
        });
        if (data.reply) {
          appendMessage({ role: "assistant", text: data.reply });
        }
        if (data.pendingAction) {
          appendMessage({ role: "confirm", pendingAction: data.pendingAction });
        }
      } catch (error) {
        toast.error(error?.message || "Could not reach the AI assistant.");
        appendMessage({
          role: "assistant",
          text: "Something went wrong on my end — please try again.",
        });
      } finally {
        setIsSending(false);
      }
    },
    [appendMessage, toast]
  );

  const handleSend = useCallback(
    (event) => {
      event.preventDefault();
      const text = draft.trim();
      if (!text || isSending) return;
      appendMessage({ role: "user", text });
      setDraft("");
      sendToAssistant({ message: text });
    },
    [draft, isSending, appendMessage, sendToAssistant]
  );

  const handleSuggestedPrompt = useCallback(
    (prompt) => {
      if (isSending) return;
      appendMessage({ role: "user", text: prompt });
      sendToAssistant({ message: prompt });
    },
    [isSending, appendMessage, sendToAssistant]
  );

  const settlePendingAction = useCallback(
    async (messageId, decision) => {
      setMessages((current) =>
        current.map((m) => (m.id === messageId ? { ...m, resolving: true } : m))
      );
      await sendToAssistant({ confirmAction: decision });
      setMessages((current) =>
        current.map((m) =>
          m.id === messageId ? { ...m, resolving: false, resolved: true, decision } : m
        )
      );
    },
    [sendToAssistant]
  );

  const handleConfirm = useCallback(
    (messageId) => settlePendingAction(messageId, "confirm"),
    [settlePendingAction]
  );
  const handleCancel = useCallback(
    (messageId) => settlePendingAction(messageId, "cancel"),
    [settlePendingAction]
  );

  const showSuggestions = messages.length === 1;

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="flex h-[600px] max-h-[calc(100vh-7rem)] w-[400px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-xl border border-border bg-card shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <div>
                <p className="flex items-center gap-1.5 text-sm font-semibold text-foreground">
                  <SparklesIcon className="h-4 w-4 text-primary" />
                  DeliverFlow AI
                </p>
                <p className="text-xs text-muted">Your delivery operations assistant</p>
              </div>
              <button
                type="button"
                onClick={closeAiAssistant}
                aria-label="Close AI assistant"
                className="text-muted hover:text-foreground"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div
              ref={messageListRef}
              className="flex min-h-0 flex-1 flex-col gap-2.5 overflow-y-auto p-4"
            >
              {messages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  onConfirm={handleConfirm}
                  onCancel={handleCancel}
                />
              ))}
              {showSuggestions && (
                <SuggestedPrompts onSelect={handleSuggestedPrompt} disabled={isSending} />
              )}
              {isSending && (
                <div className="self-start rounded-lg bg-accent px-3 py-2 text-sm text-muted">
                  Thinking…
                </div>
              )}
            </div>

            <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-border p-3">
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Ask about orders, deliveries, revenue…"
                disabled={isSending}
                className="flex-1"
                aria-label="Message"
              />
              <Button type="submit" size="md" disabled={isSending || !draft.trim()}>
                <SendIcon className="h-4 w-4" />
              </Button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <Button
        type="button"
        size="lg"
        onClick={toggleAiAssistant}
        className="gap-2 rounded-full px-5 shadow-lg"
        aria-label={isOpen ? "Close AI assistant" : "Open AI assistant"}
      >
        {isOpen ? <CloseIcon className="h-4 w-4" /> : <SparklesIcon className="h-4 w-4" />}
        <span className="text-sm font-medium">{isOpen ? "Close" : "AI"}</span>
      </Button>
    </div>
  );
}
