import { render, screen, waitFor } from '@testing-library/react';
import '@testing-library/jest-dom';
import QRScannerModal from '@/components/ui/QRScannerModal';

const mockPush = jest.fn();

jest.mock('next/navigation', () => ({
  useRouter: () => ({ push: mockPush }),
}));

jest.mock('next-intl', () => ({
  useTranslations: () => (key: string) => key,
}));

const PLAYER_ID = `G${'A'.repeat(55)}`;

let rafCallbacks: FrameRequestCallback[] = [];
let rafId = 0;
const stopTrack = jest.fn();
let getUserMedia: jest.Mock;
let detect: jest.Mock;

function runNextFrame() {
  const callbacks = rafCallbacks;
  rafCallbacks = [];
  for (const callback of callbacks) callback(0);
}

beforeAll(() => {
  Object.defineProperty(HTMLMediaElement.prototype, 'readyState', {
    configurable: true,
    get: () => 2,
  });
  Object.defineProperty(HTMLMediaElement.prototype, 'play', {
    configurable: true,
    writable: true,
    value: jest.fn().mockResolvedValue(undefined),
  });
});

beforeEach(() => {
  mockPush.mockReset();
  stopTrack.mockReset();
  rafCallbacks = [];
  rafId = 0;
  detect = jest.fn();

  jest.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    rafCallbacks.push(callback);
    return ++rafId;
  });
  jest.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});

  getUserMedia = jest.fn().mockResolvedValue({
    getTracks: () => [{ stop: stopTrack }],
  });
  Object.defineProperty(window.navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia },
  });

  class FakeBarcodeDetector {
    detect = (source: unknown) => detect(source);
  }
  (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector =
    FakeBarcodeDetector;
});

afterEach(() => {
  jest.restoreAllMocks();
  delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;
});

describe('QRScannerModal', () => {
  it('opens the scanned player profile, closes the modal and stops the camera', async () => {
    detect.mockResolvedValue([
      { rawValue: `${window.location.origin}/en/player/${PLAYER_ID}` },
    ]);
    const onClose = jest.fn();

    render(<QRScannerModal isOpen onClose={onClose} />);

    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    await waitFor(() => {
      runNextFrame();
      expect(mockPush).toHaveBeenCalledWith(`/en/player/${PLAYER_ID}`);
    });
    expect(onClose).toHaveBeenCalled();
    expect(stopTrack).toHaveBeenCalled();
  });

  it('shows an inline error for an invalid QR and keeps scanning', async () => {
    detect.mockResolvedValue([{ rawValue: 'https://example.com/not-a-player' }]);

    render(<QRScannerModal isOpen onClose={jest.fn()} />);

    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    await waitFor(() => {
      runNextFrame();
      expect(screen.getByRole('alert')).toHaveTextContent('qr_scan_invalid');
    });
    expect(mockPush).not.toHaveBeenCalled();
  });

  it('shows a message when camera permission is denied', async () => {
    getUserMedia.mockRejectedValue(new Error('denied'));

    render(<QRScannerModal isOpen onClose={jest.fn()} />);

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'qr_scan_permission_denied',
      ),
    );
  });

  it('shows a message when the browser does not support QR scanning', async () => {
    delete (window as unknown as { BarcodeDetector?: unknown }).BarcodeDetector;

    render(<QRScannerModal isOpen onClose={jest.fn()} />);

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(
        'qr_scan_unsupported',
      ),
    );
    expect(getUserMedia).not.toHaveBeenCalled();
  });

  it('stops the camera stream when unmounted', async () => {
    detect.mockResolvedValue([]);
    const { unmount } = render(<QRScannerModal isOpen onClose={jest.fn()} />);

    await waitFor(() => expect(getUserMedia).toHaveBeenCalled());
    await waitFor(() => {
      runNextFrame();
      expect(detect).toHaveBeenCalled();
    });

    unmount();
    expect(stopTrack).toHaveBeenCalled();
  });
});
