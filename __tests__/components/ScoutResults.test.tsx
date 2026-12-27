import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';

// ── Mocks ─────────────────────────────────────────────────────────────────────

const mockRouterReplace = jest.fn();
jest.mock('next/navigation', () => ({
  useRouter: () => ({ replace: mockRouterReplace }),
  useSearchParams: () => ({ get: () => null, toString: () => '' }),
}));

jest.mock('@/hooks/useMilestonesBatch', () => ({
  useMilestonesBatch: () => ({ milestonesById: {}, isLoading: false }),
}));

jest.mock('@/components/PlayerCardSkeleton', () => ({
  __esModule: true,
  default: () => <div data-testid="player-card-skeleton" />,
}));

jest.mock('@/components/scout/VirtualizedPlayerGrid', () => {
  const React = require('react');
  const VirtualizedPlayerGrid = React.forwardRef(
    function MockVirtualizedPlayerGrid(
      {
        items,
        getKey,
        renderItem,
      }: {
        items: Array<{ id: string }>;
        getKey: (item: { id: string }) => string;
        renderItem: (item: { id: string }) => React.ReactNode;
      },
      ref: React.Ref<unknown>,
    ) {
      React.useImperativeHandle(ref, () => ({
        scrollToItemIndex: jest.fn(),
      }));
      return (
        <div data-testid="virtualized-player-grid">
          {items.map((item) => (
            <div key={getKey(item)}>{renderItem(item)}</div>
          ))}
        </div>
      );
    },
  );
  return { __esModule: true, default: VirtualizedPlayerGrid };
});

// ── Import the component under test (after mocks) ────────────────────────────

import ScoutResults, { PAGE_SIZE } from '@/components/scout/ScoutResults';

// ── Helpers ───────────────────────────────────────────────────────────────────

function makePlayers(count: number) {
  return Array.from({ length: count }, (_, i) =>
    ({ id: `player-${i + 1}` }) as never,
  );
}

function renderScoutResults(
  overrides: Partial<React.ComponentProps<typeof ScoutResults>> = {},
) {
  const props: React.ComponentProps<typeof ScoutResults> = {
    players: [],
    showSkeletons: false,
    showEmptyState: false,
    onResetFilters: jest.fn(),
    renderPlayer: (player) => (
      <div data-testid="rendered-player">{player.id}</div>
    ),
    ...overrides,
  };
  return { props, ...render(<ScoutResults {...props} />) };
}

beforeEach(() => {
  jest.clearAllMocks();
});

// ── Test suites ───────────────────────────────────────────────────────────────

describe('ScoutResults', () => {
  it('renders skeleton cards while loading', () => {
    renderScoutResults({ showSkeletons: true });
    expect(screen.getAllByTestId('player-card-skeleton')).toHaveLength(
      PAGE_SIZE,
    );
  });

  it('renders the empty state with an illustration and a reset action', () => {
    const onResetFilters = jest.fn();
    renderScoutResults({ showEmptyState: true, onResetFilters });

    expect(screen.getByTestId('empty-state')).toBeInTheDocument();
    expect(screen.getByText('No players found')).toBeInTheDocument();
    expect(
      screen.getByTestId('empty-state-illustration-slot'),
    ).toBeInTheDocument();
    const illustration = screen.getByTestId('empty-state-illustration');
    expect(illustration).toBeInTheDocument();
    expect(illustration).toHaveAttribute('aria-hidden', 'true');

    fireEvent.click(screen.getByRole('button', { name: 'Reset Filters' }));
    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });

  it('renders players through the virtualized grid', () => {
    renderScoutResults({ players: makePlayers(2) });
    expect(screen.getByTestId('virtualized-player-grid')).toBeInTheDocument();
    expect(screen.getAllByTestId('rendered-player')).toHaveLength(2);
  });

  it('omits pagination when results fit on a single page', () => {
    renderScoutResults({ players: makePlayers(PAGE_SIZE) });
    expect(
      screen.queryByRole('navigation', { name: /player list pagination/i }),
    ).not.toBeInTheDocument();
  });

  it('paginates and updates the URL when results span multiple pages', () => {
    renderScoutResults({ players: makePlayers(PAGE_SIZE + 1) });

    expect(screen.getByText('Page 1 of 2')).toBeInTheDocument();
    const next = screen.getByTestId('pagination-next');
    act(() => {
      fireEvent.click(next);
    });

    expect(screen.getByText('Page 2 of 2')).toBeInTheDocument();
    expect(mockRouterReplace).toHaveBeenCalledWith('?page=2');
  });
});
