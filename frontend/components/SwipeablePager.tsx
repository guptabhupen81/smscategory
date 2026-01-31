// Native implementation with PagerView
import React, { ReactNode, forwardRef } from 'react';
import { View, StyleSheet } from 'react-native';
import PagerView from 'react-native-pager-view';

interface SwipeablePagerProps {
  children: ReactNode;
  currentIndex: number;
  onPageSelected?: (index: number) => void;
}

const SwipeablePager = forwardRef<PagerView, SwipeablePagerProps>(
  ({ children, currentIndex, onPageSelected }, ref) => {
    const childArray = React.Children.toArray(children);
    
    return (
      <PagerView
        ref={ref}
        style={styles.container}
        initialPage={currentIndex}
        onPageSelected={(e) => onPageSelected?.(e.nativeEvent.position)}
      >
        {childArray.map((child, index) => (
          <View key={index} style={styles.page}>
            {child}
          </View>
        ))}
      </PagerView>
    );
  }
);

export default SwipeablePager;

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  page: {
    flex: 1,
  },
});

