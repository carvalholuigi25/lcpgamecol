import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';

import { api } from '@/api';
import { i18n } from '@/i18n';
import { ThemeProvider } from '@/theme';

import ChatbotScreen from '../../app/(tabs)/chatbot';

const postSpy = jest.spyOn(api, 'post');

beforeEach(() => postSpy.mockReset());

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
});
