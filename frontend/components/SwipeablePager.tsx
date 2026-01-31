import React, { useRef, useCallback, ReactNode } from 'react';
import { View, StyleSheet, Platform, FlatList, Dimensions } from 'react-native';

const { width: SCREEN_WIDTH } = Dimensions.get('window');

interface SwipeablePagerProps {
  pages: ReactNode[];
  currentIndex: number;
  onPageSelected: (index: number) => void;
}

// For native platforms, we'll use PagerView
// For web, we use a simpler FlatList-based approach
let PagerViewComponent: any = null;

// This component provides a cross-platform swipeable pager
export default function SwipeablePager({ pages, currentIndex, onPageSelected }: SwipeablePagerProps) {
  const flatListRef = useRef<FlatList>(null);
  const pagerRef = useRef<any>(null);

  const handlePageChange = useCallback((index: number) => {
    onPageSelected(index);
  }, [onPageSelected]);

  // Web implementation using FlatList with horizontal scrolling
  if (Platform.OS === 'web') {
    return (
      <View style={styles.container}>
        {/* On web, just show the current page without swipe */}
        <View style={styles.pageContainer}>
          {pages[currentIndex]}
        </View>
      </View>
    );
  }

  // Native implementation - try to use PagerView
  if (!PagerViewComponent) {
    try {
      PagerViewComponent = require('react-native-pager-view').default;
    } catch (e) {
      console.log('PagerView not available, falling back to simple view');
    }
  }

  if (PagerViewComponent) {
    return (
      <PagerViewComponent
        ref={pagerRef}
        style={styles.container}
        initialPage={currentIndex}
        onPageSelected={(e: any) => handlePageChange(e.nativeEvent.position)}
      >
        {pages.map((page, index) => (
          <View key={index} style={styles.pageContainer}>
            {page}
          </View>
        ))}
      </PagerViewComponent>
    );
  }

  // Fallback - just show current page
  return (
    <View style={styles.container}>
      <View style={styles.pageContainer}>
        {pages[currentIndex]}
      </View>
    </View>
  );
}

// Export a method to programmatically set page
export function setPage(pagerRef: any, index: number) {
  if (pagerRef?.current?.setPage) {
    pagerRef.current.setPage(index);
  }
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  pageContainer: {
    flex: 1,
  },
});
