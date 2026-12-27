/**
 * @jest-environment jsdom
 */

import React from 'react';
import { createRoot, type Root } from 'react-dom/client';
import PwaDeepLinkHint from '@/components/PwaDeepLinkHint';

jest.mock('next/navigation', () => ({
  usePathname: () => '/en/player/42',
}));

jest.mock('@/lib/pwaDeepLink', () => {
  const actual = jest.requireActual('@/lib/pwaDeepLink');
  return {
    ...actual,
    buildAndroidIntentUrl: jest.fn(
      () => 'intent://scoutoff.app/en/player/42#Intent;scheme=https;end',
    ),
  };
});

type Act = (cb: () => void | Promise<void>) => Promise<void> | void;

function getAct(): Act {
  const react = React as unknown as { act?: Act };
  if (typeof react.act === 'function') return react.act;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const testUtils = require('react-dom/test-utils');
  return testUtils.act as Act;
}

const mocked = navigator as Navigator & {
  getInstalledRelatedApps?: () => Promise<unknown[]>;
};

function stubInstalledApps(apps: unknown[] | null) {
  if (apps === null) {
    delete mocked.getInstalledRelatedApps;
    return;
  }
  Object.defineProperty(mocked, 'getInstalledRelatedApps', {
    configurable: true,
    writable: true,
    value: () => Promise.resolve(apps),
  });
}

describe('PwaDeepLinkHint', () => {
  let container: HTMLDivElement;
  let root: Root;

  beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT?: boolean })
      .IS_REACT_ACT_ENVIRONMENT = true;
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
  });

  afterEach(async () => {
    const act = getAct();
    await act(async () => {
      root.unmount();
    });
    container.remove();
    stubInstalledApps(null);
  });

  it('offers to reopen a shared player profile in the installed app', async () => {
    stubInstalledApps([{ platform: 'webapp', url: 'https://scoutoff.app/' }]);
    const act = getAct();
    await act(async () => {
      root.render(<PwaDeepLinkHint />);
    });

    const hint = container.querySelector('[data-testid="pwa-deep-link-hint"]');
    expect(hint).not.toBeNull();
    expect(hint?.textContent).toContain('ScoutOff app');

    const link = container.querySelector('a');
    expect(link?.getAttribute('href')).toContain('intent://');
  });

  it('renders nothing when the platform reports no installed app', async () => {
    stubInstalledApps([]);
    const act = getAct();
    await act(async () => {
      root.render(<PwaDeepLinkHint />);
    });

    expect(
      container.querySelector('[data-testid="pwa-deep-link-hint"]'),
    ).toBeNull();
  });

  it('hides the hint after it is dismissed', async () => {
    stubInstalledApps([{ platform: 'webapp' }]);
    const act = getAct();
    await act(async () => {
      root.render(<PwaDeepLinkHint />);
    });

    const button = container.querySelector('button');
    expect(button).not.toBeNull();

    await act(async () => {
      button?.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });

    expect(
      container.querySelector('[data-testid="pwa-deep-link-hint"]'),
    ).toBeNull();
  });
});
