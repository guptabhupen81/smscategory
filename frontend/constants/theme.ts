// Ocean Blue Theme Constants
export const THEME = {
  // Primary colors
  primary: '#0077B6',
  primaryDark: '#005A8C',
  primaryLight: '#00A8E8',
  
  // Background colors
  background: '#E8F4F8',
  surface: '#FFFFFF',
  surfaceSecondary: '#F0F8FF',
  
  // Text colors
  textPrimary: '#1A1A2E',
  textSecondary: '#4A5568',
  textLight: '#718096',
  textOnPrimary: '#FFFFFF',
  
  // Category colors
  categories: {
    otp: '#FF9500',
    transact: '#00B894',
    remind: '#9B59B6',
    promo: '#E17055',
    personal: '#0077B6',
    others: '#636E72',
  },
  
  // Status colors
  success: '#00B894',
  warning: '#FDCB6E',
  error: '#E17055',
  info: '#74B9FF',
  
  // Border and shadow
  border: '#B2D4E8',
  shadow: 'rgba(0, 119, 182, 0.1)',
  
  // Tab bar
  tabActive: '#0077B6',
  tabInactive: '#90CDF4',
  tabBackground: '#FFFFFF',
};

export const SHADOWS = {
  small: {
    shadowColor: THEME.shadow,
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.25,
    shadowRadius: 3.84,
    elevation: 2,
  },
  medium: {
    shadowColor: THEME.shadow,
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4.65,
    elevation: 4,
  },
};
