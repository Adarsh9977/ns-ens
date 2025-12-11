import { track } from '@vercel/analytics';

// Custom analytics events for ENS Social Network
export const analytics = {
  // Track ENS profile loading
  trackProfileLoad: (ensName: string, success: boolean) => {
    track('profile_load', {
      ensName,
      success,
      timestamp: Date.now()
    });
  },

  // Track friendship creation
  trackFriendshipCreated: (type: 'manual' | 'social' | 'mixed', from: string, to: string) => {
    track('friendship_created', {
      type,
      from,
      to,
      timestamp: Date.now()
    });
  },

  // Track social connection detection
  trackSocialDetection: (profileCount: number, connectionsFound: number) => {
    track('social_detection', {
      profileCount,
      connectionsFound,
      timestamp: Date.now()
    });
  },

  // Track network visualization usage
  trackNetworkVisualization: (nodeCount: number, edgeCount: number) => {
    track('network_visualization', {
      nodeCount,
      edgeCount,
      timestamp: Date.now()
    });
  },

  // Track ENS profile resolution errors
  trackProfileError: (ensName: string, errorType: string) => {
    track('profile_error', {
      ensName,
      errorType,
      timestamp: Date.now()
    });
  }
};

// Track page views
export const trackPageView = (pageName: string) => {
  track('page_view', {
    page: pageName,
    timestamp: Date.now()
  });
};