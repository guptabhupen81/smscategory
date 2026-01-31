// Web implementation - no swipe, just show current content
import React, { ReactNode } from 'react';
import { View, StyleSheet } from 'react-native';

interface SwipeablePagerProps {
  children: ReactNode;
  currentIndex: number;
  onPageSelected?: (index: number) => void;
}

export default function SwipeablePager({ children, currentIndex }: SwipeablePagerProps) {
  const childArray = React.Children.toArray(children);
  
  return (
    <View style={styles.container}>
      {childArray[currentIndex] || childArray[0]}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
});
