import { render, screen } from '@testing-library/react-native';
import { App } from '../src/App';

describe('apps/mobile', () => {
  it('T0: the app renders a blank root view', async () => {
    await render(<App />);
    expect(screen.getByTestId('app-root')).toBeTruthy();
  });
});
