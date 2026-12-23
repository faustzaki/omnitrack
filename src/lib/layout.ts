import { useWindowDimensions } from 'react-native';

/** Titik putus tata letak: >= 768 dua kolom, >= 960 navigasi samping. */
export function useLayout() {
  const { width } = useWindowDimensions();
  return { columns: width >= 768, desktop: width >= 960 };
}
