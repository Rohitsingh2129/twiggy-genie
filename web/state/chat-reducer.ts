import type { Allergen, ChatEvent, Dish, Order, Preview, PreviewProblem, Replaced } from "@/lib/types";

/** One piece of a reply. A reply is a list of these, in the order they arrived. */
export type Part =
  | { kind: "text"; text: string }
  | { kind: "tool"; id: string; name: string; input: unknown; status: "running" | "ok" | "failed" | "stopped"; summary: string; output: unknown; duration_ms: number | null }
  | { kind: "dishes"; dishes: Dish[]; replaces: Replaced | null }
  | { kind: "save_allergens"; allergens: Allergen[] }
  | { kind: "clarify"; question: string; options: string[] }
  | { kind: "preview"; preview: Preview }
  | { kind: "order"; order: Order; placed: boolean }
  | { kind: "problem"; code: string; message: string };

export interface Message {
  id: string;
  /** "update" is an order status pushed by the server, not a reply. */
  from: "user" | "genie" | "update";
  state: "streaming" | "done" | "stopped" | "failed";
  parts: Part[];
}

export interface ChatState {
  messages: Message[];
  isStreaming: boolean;
  /** Genie's latest preview. usePreviewStatus() says whether it is still valid. */
  preview: Preview | null;
  previewProblem: PreviewProblem | null;
  /** Id of the last preview Genie ever made here. Checkout compares it with its own. */
  lastPreviewId: string | null;
  /** The last order Genie placed. Null again once checkout has placed a newer one. */
  placedOrder: Order | null;
}

export const emptyChat: ChatState = {
  messages: [], isStreaming: false, preview: null, previewProblem: null, lastPreviewId: null, placedOrder: null,
};

export type ChatAction =
  | { type: "ask"; id: string; text: string }
  | { type: "retry"; id: string }
  | { type: "event"; event: ChatEvent }
  | { type: "end"; state: "done" | "stopped" | "failed"; message?: string; sentPreviewId?: string }
  | { type: "outcome"; order: Order | null | "unknown" }
  | { type: "order_update"; id: string; order: Order }
  | { type: "dismiss_preview" }
  | { type: "outdate_preview" }
  | { type: "outdate_order" }
  | { type: "reset" };

const newReply = (id: string): Message => ({ id, from: "genie", state: "streaming", parts: [] });

function editReply(state: ChatState, edit: (message: Message) => Message): ChatState {
  return { ...state, messages: state.messages.map((it) => (it.state === "streaming" ? edit(it) : it)) };
}

function addPart(state: ChatState, part: Part): ChatState {
  return editReply(state, (message) => ({ ...message, parts: [...message.parts, part] }));
}

function addText(message: Message, text: string): Message {
  const last = message.parts.at(-1);
  if (last?.kind !== "text") return { ...message, parts: [...message.parts, { kind: "text", text }] };
  return { ...message, parts: [...message.parts.slice(0, -1), { kind: "text", text: last.text + text }] };
}

function applyEvent(state: ChatState, event: ChatEvent): ChatState {
  switch (event.type) {
    case "text_delta":
      return editReply(state, (message) => addText(message, event.text));
    case "tool_start":
      return addPart(state, { kind: "tool", id: event.id, name: event.name, input: event.input, status: "running", summary: "", output: null, duration_ms: null });
    case "tool_end":
      return editReply(state, (message) => ({
        ...message,
        parts: message.parts.map((part) => part.kind === "tool" && part.id === event.id
          ? { ...part, status: event.ok ? "ok" : "failed", summary: event.summary, output: event.output, duration_ms: event.duration_ms }
          : part),
      }));
    case "dishes":
      return addPart(state, { kind: "dishes", dishes: event.dishes, replaces: event.replaces });
    case "save_allergens":
      return addPart(state, { kind: "save_allergens", allergens: event.allergens });
    case "clarify":
      return addPart(state, { kind: "clarify", question: event.question, options: event.options });
    case "preview": {
      const { type, ...preview } = event;
      return { ...addPart(state, { kind: "preview", preview }), preview, previewProblem: null, lastPreviewId: preview.confirmation_id };
    }
    case "preview_closed":
      return event.confirmation_id === state.preview?.confirmation_id ? { ...state, preview: null, previewProblem: null } : state;
    case "order": {
      const next = addPart(state, { kind: "order", order: event.order, placed: event.placed });
      return event.placed ? { ...next, preview: null, previewProblem: null, placedOrder: event.order } : next;
    }
    case "error": {
      const next = addPart(state, { kind: "problem", code: event.code, message: event.message });
      return event.code.startsWith("preview_") ? { ...next, previewProblem: "rejected" } : next;
    }
    default:
      return state; // "cart" goes to the cart state, "done" is handled by the reader.
  }
}

function endReply(state: ChatState, action: Extract<ChatAction, { type: "end" }>): ChatState {
  const ended = editReply(state, (message) => ({
    ...message,
    state: action.state,
    parts: [
      ...message.parts.map((part) => part.kind === "tool" && part.status === "running" ? { ...part, status: "stopped" as const } : part),
      ...(action.message ? [{ kind: "problem" as const, code: "failed", message: action.message }] : []),
    ],
  }));
  // A yes to it may have reached the server before the reply was cut off. A preview
  // that only arrived in this reply is complete, so it stays valid.
  const mustCheck = action.state !== "done" && state.previewProblem === null
    && state.preview !== null && state.preview.confirmation_id === action.sentPreviewId;
  return { ...ended, isStreaming: false, previewProblem: mustCheck ? "checking" : state.previewProblem };
}

/** What the order list said after a reply was cut off. */
function applyOutcome(state: ChatState, order: Order | null | "unknown"): ChatState {
  if (state.previewProblem !== "checking") return state;
  if (order === "unknown") return { ...state, previewProblem: "unknown" };
  if (order === null) return { ...state, previewProblem: "not_placed" };
  const news: Message = { id: `${order.id}-placed`, from: "update", state: "done", parts: [{ kind: "order", order, placed: true }] };
  return { ...state, messages: [...state.messages, news], preview: null, previewProblem: null, placedOrder: order };
}

export function chatReducer(state: ChatState, action: ChatAction): ChatState {
  switch (action.type) {
    case "ask": {
      const question: Message = { id: `${action.id}-q`, from: "user", state: "done", parts: [{ kind: "text", text: action.text }] };
      return { ...state, isStreaming: true, messages: [...state.messages, question, newReply(action.id)] };
    }
    case "retry": {
      const lastReply = state.messages.findLastIndex((message) => message.from === "genie");
      return { ...state, isStreaming: true, messages: [...state.messages.filter((_, i) => i !== lastReply), newReply(action.id)] };
    }
    case "event":
      return applyEvent(state, action.event);
    case "end":
      return endReply(state, action);
    case "outcome":
      return applyOutcome(state, action.order);
    case "order_update": {
      const update: Message = { id: action.id, from: "update", state: "done", parts: [{ kind: "order", order: action.order, placed: false }] };
      return { ...state, messages: [...state.messages, update] };
    }
    case "dismiss_preview":
      return { ...state, preview: null, previewProblem: null };
    case "outdate_preview":
      return state.preview && !state.previewProblem ? { ...state, previewProblem: "replaced" } : state;
    case "outdate_order":
      return { ...state, placedOrder: null };
    case "reset":
      return { ...emptyChat, lastPreviewId: state.lastPreviewId };
  }
}
