import { api } from '@/api';

export type ChatbotReply = {
  command: string;
  reply: string;
};

export function sendChatbotCommand(message: string) {
  return api.post<ChatbotReply>('/chatbot/command', { message });
}
