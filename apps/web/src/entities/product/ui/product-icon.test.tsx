import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { PRODUCT_ICON_KEYS } from '@fena-test-task/shared';
import { PRODUCT_ICONS, findProductIcon } from '../config/product-icons';
import { ProductIcon } from './product-icon';

describe('findProductIcon', () => {
  it('knows every curated key', () => {
    for (const key of PRODUCT_ICON_KEYS) expect(findProductIcon(key)).toBe(PRODUCT_ICONS[key]);
  });

  it('answers null for no key and for a key the list no longer holds', () => {
    expect(findProductIcon(null)).toBeNull();
    expect(findProductIcon('retired-key')).toBeNull();
    expect(findProductIcon('constructor')).toBeNull();
  });
});

describe('ProductIcon', () => {
  const svgOf = (container: HTMLElement) => container.querySelector('svg')?.getAttribute('class');

  it('draws the chosen icon instead of the category icon', () => {
    const chosen = render(<ProductIcon icon="headphones" category="furniture" />);
    const fallback = render(<ProductIcon icon={null} category="furniture" />);
    expect(svgOf(chosen.container)).toContain('lucide-headphones');
    expect(svgOf(fallback.container)).toContain('lucide-armchair');
  });

  it('falls back to the category icon for a key the list dropped, and to a package with none', () => {
    const dropped = render(<ProductIcon icon="retired-key" category="electronics" />);
    expect(svgOf(dropped.container)).toContain('lucide-cpu');
    const bare = render(<ProductIcon icon={null} category={null} />);
    expect(svgOf(bare.container)).toContain('lucide-package');
  });

  it('writes the category out for screen readers', () => {
    render(<ProductIcon icon="lamp" category="furniture" />);
    expect(screen.getByText('Furniture product')).toBeInTheDocument();
  });
});
