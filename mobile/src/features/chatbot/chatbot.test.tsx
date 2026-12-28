import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';

import { api } from '@/api';
import { i18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import ChatbotScreen from '../../app/(tabs)/chatbot';

const postSpy = jest.spyOn(api, 'post');
const getSpy = jest.spyOn(api, 'get');

beforeEach(() => {
  postSpy.mockReset();
  getSpy.mockReset();
  getSpy.mockResolvedValue({ avatar_url: '/admin/uploads/avatar.png' } as never);
});

it('sends typed commands to the command API and displays the fixed reply', async () => {
  postSpy.mockResolvedValue({
    command: 'searchgames',
    reply: 'Search results for "Celeste" (1):\n- Celeste (2018)',
  } as never);

  await render(
    <I18nextProvider i18n={i18n}>
      <ThemeProvider initialPreference="light">
        <ChatbotScreen />
      </ThemeProvider>
    </I18nextProvider>,
  );

  await fireEvent.changeText(screen.getByTestId('chatbot-input'), 'searchgames Celeste');
  await fireEvent.press(screen.getByRole('button', { name: 'Send' }));

  await waitFor(() =>
    expect(postSpy).toHaveBeenCalledWith('/chatbot/command', { message: 'searchgames Celeste' }),
  );
  await waitFor(() =>
    expect(screen.getByText('Search results for "Celeste" (1):\n- Celeste (2018)')).toBeTruthy(),
  );
  expect(getSpy).toHaveBeenCalledWith(
    '/users/me/profile',
    expect.objectContaining({ signal: expect.anything() }),
  );
  expect(screen.getByLabelText('You').props.children.props.source).toMatch(/avatar\.png$/);
  expect(screen.getByLabelText('You')).toBeTruthy();
  const helperAvatars = screen.getAllByLabelText('Helper');
  expect(helperAvatars).toHaveLength(2);
  expect(helperAvatars.every((avatar) => avatar.props.children.props.source)).toBe(true);
});
