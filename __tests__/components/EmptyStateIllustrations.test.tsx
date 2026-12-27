import React from 'react';
import { render, screen } from '@testing-library/react';
import '@testing-library/jest-dom';
import {
  EmptyTrayIllustration,
  NoPlayersIllustration,
  WalletNotFoundIllustration,
} from '@/components/ui/EmptyStateIllustrations';

describe('EmptyStateIllustrations', () => {
  const illustrations = [
    ['NoPlayersIllustration', NoPlayersIllustration],
    ['WalletNotFoundIllustration', WalletNotFoundIllustration],
    ['EmptyTrayIllustration', EmptyTrayIllustration],
  ] as const;

  it.each(illustrations)(
    '%s renders a decorative inline SVG',
    (_name, Illustration) => {
      const { container } = render(<Illustration />);
      const svg = screen.getByTestId('empty-state-illustration');
      expect(svg.tagName).toBe('svg');
      expect(svg).toHaveAttribute('aria-hidden', 'true');
      expect(svg).toHaveAttribute('focusable', 'false');
      expect(svg).toHaveAttribute('viewBox', '0 0 128 128');
      expect(container.querySelectorAll('svg')).toHaveLength(1);
    },
  );

  it.each(illustrations)(
    '%s applies a custom className when provided',
    (_name, Illustration) => {
      render(<Illustration className="w-10 h-10" />);
      expect(screen.getByTestId('empty-state-illustration')).toHaveClass(
        'w-10',
        'h-10',
      );
    },
  );

  it.each(illustrations)(
    '%s uses the default illustration size when no className is given',
    (_name, Illustration) => {
      render(<Illustration />);
      expect(screen.getByTestId('empty-state-illustration')).toHaveClass(
        'w-32',
        'h-32',
      );
    },
  );
});
