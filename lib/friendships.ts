// Types for friendship relationships
export interface Friendship {
  id: string;
  from: string; // ENS name
  to: string;   // ENS name  
  label?: string;
  createdAt: string;
  type: 'manual' | 'social'; // manual = user-added, social = detected from social media
}

// Database utility functions using localStorage
export class FriendshipDB {
  private static STORAGE_KEY = 'ens-friendships';

  static getFriendships(): Friendship[] {
    if (typeof window === 'undefined') return [];
    
    try {
      const stored = localStorage.getItem(this.STORAGE_KEY);
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  static addFriendship(friendship: Omit<Friendship, 'id' | 'createdAt'>): Friendship {
    const friendships = this.getFriendships();
    
    // Check if friendship already exists (in either direction)
    const exists = friendships.some(f => 
      (f.from === friendship.from && f.to === friendship.to) ||
      (f.from === friendship.to && f.to === friendship.from)
    );
    
    if (exists) {
      throw new Error('Friendship already exists');
    }

    const newFriendship: Friendship = {
      id: `${friendship.from}-${friendship.to}-${Date.now()}`,
      ...friendship,
      createdAt: new Date().toISOString()
    };

    const updatedFriendships = [...friendships, newFriendship];
    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(updatedFriendships));
    
    return newFriendship;
  }

  static removeFriendship(id: string): boolean {
    const friendships = this.getFriendships();
    const filtered = friendships.filter(f => f.id !== id);
    
    if (filtered.length === friendships.length) {
      return false; // No friendship found with this ID
    }

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
    return true;
  }

  static removeFriendshipByNames(from: string, to: string): boolean {
    const friendships = this.getFriendships();
    const filtered = friendships.filter(f => 
      !((f.from === from && f.to === to) || (f.from === to && f.to === from))
    );
    
    if (filtered.length === friendships.length) {
      return false; // No friendship found
    }

    localStorage.setItem(this.STORAGE_KEY, JSON.stringify(filtered));
    return true;
  }

  static getFriendshipsForENS(ensName: string): Friendship[] {
    const friendships = this.getFriendships();
    return friendships.filter(f => f.from === ensName || f.to === ensName);
  }

  static clearAllFriendships(): void {
    localStorage.removeItem(this.STORAGE_KEY);
  }
}