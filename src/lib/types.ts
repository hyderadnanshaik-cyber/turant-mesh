export type MessageType = "alert" | "info" | "safe" | "ack";

export interface Message {
  id: string;
  content: string;
  type: MessageType;
  timestamp: number;
  expiry: number;
  lat?: number;
  lon?: number;
  locationName?: string;
  imageData?: string;
  audioData?: string;
  checkpoints?: { id: string; text: string }[];
  category?: "general" | "food" | "water" | "shelter" | "medical" | "power";
}

export const TYPE_META: Record<MessageType, { label: string; tone: string }> = {
  alert: { label: "Alert", tone: "alert" },
  info: { label: "Info", tone: "info" },
  safe: { label: "Safe Route", tone: "safe" },
  ack: { label: "Response", tone: "info" },
};
