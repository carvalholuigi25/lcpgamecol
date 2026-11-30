import { api, type Schemas } from '@/api';

export type FeedbackCategory = NonNullable<Schemas['FeedbackCreate']['category']>;

/** routes/users/feedback.py _feedback() */
export type MyFeedback = {
  id: number;
  category: FeedbackCategory;
  subject: string;
  message: string;
  status: string;
  reply: string | null;
  replied_by: string | null;
  replied_at: string | null;
  created_at: string;
};

export const FEEDBACK_CATEGORIES: { value: FeedbackCategory; label: string; icon: string }[] = [
  { value: 'bug', label: 'Bug', icon: '🐞' },
  { value: 'idea', label: 'Idea', icon: '💡' },
  { value: 'question', label: 'Question', icon: '❓' },
  { value: 'praise', label: 'Praise', icon: '🎉' },
  { value: 'other', label: 'Other', icon: '💬' },
];

export const SUBJECT_MAX = 120;
export const MESSAGE_MAX = 4000;

export const sendFeedback = (body: {
  category: FeedbackCategory;
  subject: string;
  message: string;
}) => api.post<MyFeedback>('/feedback', body);

export const fetchMyFeedback = (signal?: AbortSignal) =>
  api.get<MyFeedback[]>('/feedback/mine', signal ? { signal } : {});
