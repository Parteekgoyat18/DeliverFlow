"use client";

import { useCallback, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import api from "@/lib/axios";
import { useUI } from "@/context/UIContext";
import { useToast } from "@/context/ToastContext";
import { cn } from "@/lib/cn";
import { formatCurrency } from "@/lib/format";
import { Button } from "@/components/ui/Button";
import { Input } from "@/components/ui/Input";
import {
  ChatBubbleIcon,
  SendIcon,
  CloseIcon,
  CheckCircleIcon,
} from "@/components/layout/icons";
import { FormattedMessageText } from "@/components/ai/FormattedMessageText";

const GREETING = {
  id: "greeting",
  role: "assistant",
  text: "Hi! I can help you place an order — just tell me what you'd like, and I'll ask for anything I still need.",
};

function OrderConfirmationCard({ order }) {
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-success/20 bg-success-bg p-3 text-sm">
      <div className="flex items-center gap-2 font-medium text-success">
        <CheckCircleIcon className="h-4 w-4 shrink-0" />
        Order {order.orderNumber} placed
      </div>
      <ul className="flex flex-col gap-0.5 text-foreground">
        {order.items.map((item, index) => (
          <li key={index} className="flex justify-between gap-3">
            <span className="text-muted">
              {item.quantity} × {item.name}
            </span>
            <span>{formatCurrency(item.subtotal)}</span>
          </li>
        ))}
      </ul>
      <div className="flex justify-between border-t border-border pt-2 font-medium">
        <span>Total</span>
        <span>{formatCurrency(order.totalAmount)}</span>
      </div>
    </div>
  );
}

function MessageBubble({ message }) {
  if (message.role === "order") {
    return <OrderConfirmationCard order={message.order} />;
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
 * Floating conversational order-placement assistant, mounted only for
 * CUSTOMER-role users (AppShell.jsx). Open/close state lives in UIContext
 * so both the floating trigger here and the shortcut button next to the
 * sidebar logo (Sidebar.jsx) control the same instance. Keeps two parallel
 * bits of state: a plain `messages` array purely for rendering, and a
 * `historyRef` holding the last raw Anthropic messages array the server
 * returned — resent verbatim on the next turn since the API is stateless
 * (aiOrderAssistant.service.js never persists a chat session).
 */
export function OrderAssistantWidget() {
  const toast = useToast();
  const { isAiAssistantOpen: isOpen, closeAiAssistant, toggleAiAssistant } = useUI();
  const [messages, setMessages] = useState([GREETING]);
  const [draft, setDraft] = useState("");
  const [isSending, setIsSending] = useState(false);
  const historyRef = useRef([]);
  const nextIdRef = useRef(1);

  const appendMessage = useCallback((message) => {
    const id = nextIdRef.current++;
    setMessages((current) => [...current, { id, ...message }]);
  }, []);

  const handleSend = useCallback(
    async (event) => {
      event.preventDefault();
      const text = draft.trim();
      if (!text || isSending) return;

      appendMessage({ role: "user", text });
      setDraft("");
      setIsSending(true);

      try {
        const { data } = await api.post("/customers/me/ai-assistant", {
          history: historyRef.current,
          message: text,
        });
        historyRef.current = data.history ?? [];
        appendMessage({ role: "assistant", text: data.reply });
        if (data.orderCreated && data.order) {
          appendMessage({ role: "order", order: data.order });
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
    [draft, isSending, appendMessage, toast]
  );

  return (
    <div className="fixed bottom-5 right-5 z-50 flex flex-col items-end gap-3">
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.98 }}
            transition={{ duration: 0.15, ease: "easeOut" }}
            className="flex h-[520px] max-h-[calc(100vh-7rem)] w-[360px] max-w-[calc(100vw-2.5rem)] flex-col overflow-hidden rounded-lg border border-border bg-card shadow-lg"
          >
            <div className="flex items-center justify-between border-b border-border px-4 py-3">
              <p className="text-sm font-medium text-foreground">Order assistant</p>
              <button
                type="button"
                onClick={closeAiAssistant}
                aria-label="Close order assistant"
                className="text-muted hover:text-foreground"
              >
                <CloseIcon className="h-4 w-4" />
              </button>
            </div>

            <div className="flex flex-1 flex-col gap-2 overflow-y-auto p-4">
              {messages.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
              {isSending && (
                <div className="self-start rounded-lg bg-accent px-3 py-2 text-sm text-muted">
                  Typing…
                </div>
              )}
            </div>

            <form onSubmit={handleSend} className="flex items-center gap-2 border-t border-border p-3">
              <Input
                value={draft}
                onChange={(event) => setDraft(event.target.value)}
                placeholder="Tell me what you'd like to order…"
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
        className="h-14 w-14 rounded-full p-0 shadow-lg"
        aria-label={isOpen ? "Close order assistant" : "Open order assistant"}
      >
        {isOpen ? <CloseIcon className="h-5 w-5" /> : <ChatBubbleIcon className="h-5 w-5" />}
      </Button>
    </div>
  );
}
