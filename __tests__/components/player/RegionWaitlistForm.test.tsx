import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import RegionWaitlistForm from '@/components/player/RegionWaitlistForm';

describe('RegionWaitlistForm', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.clearAllMocks();
  });

  it('submits email and region and confirms successful signup', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({ message: 'You are on the waitlist. Thank you.' }),
    }) as jest.Mock;

    render(<RegionWaitlistForm />);
    fireEvent.change(screen.getByLabelText(/Country or region/i), {
      target: { value: 'Central Africa' },
    });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'player@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join waitlist' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'You are on the waitlist. Thank you.',
      );
    });
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/region-waitlist',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          email: 'player@example.com',
          region: 'Central Africa',
        }),
      }),
    );
  });

  it('shows an error instead of claiming success when the API fails', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({ error: 'The regional waitlist is not configured yet.' }),
    }) as jest.Mock;

    render(<RegionWaitlistForm />);
    fireEvent.change(screen.getByLabelText(/Country or region/i), {
      target: { value: 'Central Africa' },
    });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'player@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join waitlist' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'The regional waitlist is not configured yet.',
      );
    });
  });

  it('shows the network error message when the request throws', async () => {
    global.fetch = jest.fn().mockRejectedValue(new Error('Network down')) as jest.Mock;

    render(<RegionWaitlistForm />);
    fireEvent.change(screen.getByLabelText(/Country or region/i), {
      target: { value: 'Central Africa' },
    });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'player@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join waitlist' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent('Network down');
    });
  });

  it('shows a generic error when a non-Error value is thrown', async () => {
    global.fetch = jest.fn().mockRejectedValue('unexpected') as jest.Mock;

    render(<RegionWaitlistForm />);
    fireEvent.change(screen.getByLabelText(/Country or region/i), {
      target: { value: 'Central Africa' },
    });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'player@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join waitlist' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Could not join the waitlist right now. Please try again.',
      );
    });
  });

  it('shows a fallback error when the API omits an error message', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: false,
      json: async () => ({}),
    }) as jest.Mock;

    render(<RegionWaitlistForm />);
    fireEvent.change(screen.getByLabelText(/Country or region/i), {
      target: { value: 'Central Africa' },
    });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'player@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join waitlist' }));

    await waitFor(() => {
      expect(screen.getByRole('alert')).toHaveTextContent(
        'Could not join the waitlist right now.',
      );
    });
  });

  it('shows a fallback success message when the API omits one', async () => {
    global.fetch = jest.fn().mockResolvedValue({
      ok: true,
      json: async () => ({}),
    }) as jest.Mock;

    render(<RegionWaitlistForm />);
    fireEvent.change(screen.getByLabelText(/Country or region/i), {
      target: { value: 'Central Africa' },
    });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'player@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join waitlist' }));

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent(
        'You are on the waitlist. Thank you for your interest.',
      );
    });
  });

  it('disables the submit button while the request is in flight', async () => {
    let resolveFetch!: (value: { ok: boolean; json: () => Promise<{ message: string }> }) => void;
    global.fetch = jest.fn().mockImplementation(
      () =>
        new Promise((resolve) => {
          resolveFetch = resolve;
        }),
    ) as jest.Mock;

    render(<RegionWaitlistForm />);
    fireEvent.change(screen.getByLabelText(/Country or region/i), {
      target: { value: 'Central Africa' },
    });
    fireEvent.change(screen.getByLabelText(/Email address/i), {
      target: { value: 'player@example.com' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Join waitlist' }));

    expect(screen.getByRole('button', { name: 'Joining…' })).toBeDisabled();

    resolveFetch({ ok: true, json: async () => ({ message: 'Done' }) });

    await waitFor(() => {
      expect(screen.getByRole('status')).toHaveTextContent('Done');
    });
  });
});
