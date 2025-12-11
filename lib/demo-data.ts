import { FriendshipDB } from '@/lib/friendships';

export const addDemoFriendships = () => {
  // Clear existing friendships first
  FriendshipDB.clearAllFriendships();
  
  // Add some demo friendships
  try {
    FriendshipDB.addFriendship({
      from: 'vitalik.eth',
      to: 'ens.eth',
      label: 'Ethereum Contributors',
      type: 'manual'
    });

    FriendshipDB.addFriendship({
      from: 'vitalik.eth', 
      to: 'nick.eth',
      label: 'Core Developers',
      type: 'manual'
    });

    console.log('Demo friendships added successfully!');
  } catch (error) {
    console.error('Error adding demo friendships:', error);
  }
};

export const clearAllFriendships = () => {
  FriendshipDB.clearAllFriendships();
  console.log('All friendships cleared!');
};