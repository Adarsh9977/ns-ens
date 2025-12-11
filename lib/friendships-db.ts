// Database-integrated friendship system
export interface Friendship {
  id: string;
  from: string; // ENS name
  to: string;   // ENS name  
  label?: string;
  createdAt: string;
  type: 'manual' | 'social' | 'mixed';
  strength?: number;
  sharedPlatforms?: string[];
}

export interface ENSProfileData {
  name: string;
  ensName?: string;
  resolvedAddress?: string;
  avatar?: string;
  socialHandles: {
    twitter?: string;
    github?: string;
    discord?: string;
    telegram?: string;
  };
  textRecords: Record<string, string>;
  error?: string;
}

// Database-integrated friendship management
export class FriendshipDBService {
  private static API_BASE = '/api';

  // Sync ENS profiles to database
  static async syncProfiles(profiles: ENSProfileData[]): Promise<any> {
    try {
      const response = await fetch(`${this.API_BASE}/profiles/sync`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ profiles }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to sync profiles');
      }

      return await response.json();
    } catch (error) {
      console.error('Error syncing profiles:', error);
      throw error;
    }
  }

  // Detect social media connections
  static async detectSocialConnections(profiles: ENSProfileData[]): Promise<any> {
    try {
      const response = await fetch(`${this.API_BASE}/social/detect`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ profiles }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to detect social connections');
      }

      return await response.json();
    } catch (error) {
      console.error('Error detecting social connections:', error);
      throw error;
    }
  }

  // Get all friendships
  static async getFriendships(): Promise<Friendship[]> {
    try {
      const response = await fetch(`${this.API_BASE}/friendships`);
      
      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to fetch friendships');
      }

      const data = await response.json();
      return data.friendships || [];
    } catch (error) {
      console.error('Error fetching friendships:', error);
      // Fallback to localStorage for backward compatibility
      return this.getLocalFriendships();
    }
  }

  // Add a new friendship
  static async addFriendship(friendship: Omit<Friendship, 'id' | 'createdAt'>, profiles?: ENSProfileData[]): Promise<Friendship> {
    try {
      const response = await fetch(`${this.API_BASE}/friendships`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          from: friendship.from,
          to: friendship.to,
          label: friendship.label,
          type: friendship.type,
          profiles: profiles || []
        }),
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to create friendship');
      }

      const data = await response.json();
      return data.friendship;
    } catch (error) {
      console.error('Error adding friendship:', error);
      throw error;
    }
  }

  // Remove a friendship
  static async removeFriendship(id: string): Promise<boolean> {
    try {
      const response = await fetch(`${this.API_BASE}/friendships?id=${encodeURIComponent(id)}`, {
        method: 'DELETE',
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.error || 'Failed to delete friendship');
      }

      return true;
    } catch (error) {
      console.error('Error removing friendship:', error);
      return false;
    }
  }

  // Get friendships for a specific ENS name
  static async getFriendshipsForENS(ensName: string): Promise<Friendship[]> {
    try {
      const allFriendships = await this.getFriendships();
      return allFriendships.filter(f => f.from === ensName || f.to === ensName);
    } catch (error) {
      console.error('Error fetching friendships for ENS:', error);
      return [];
    }
  }

  // Clear all friendships (for development/testing)
  static async clearAllFriendships(): Promise<void> {
    try {
      const friendships = await this.getFriendships();
      const deletePromises = friendships
        .filter(f => f.type === 'manual') // Only clear manual friendships
        .map(f => this.removeFriendship(f.id));
      
      await Promise.allSettled(deletePromises);
    } catch (error) {
      console.error('Error clearing friendships:', error);
    }
  }

  // Backward compatibility: Get friendships from localStorage
  private static getLocalFriendships(): Friendship[] {
    if (typeof window === 'undefined') return [];
    
    try {
      const stored = localStorage.getItem('ens-friendships');
      return stored ? JSON.parse(stored) : [];
    } catch {
      return [];
    }
  }

  // Migrate localStorage friendships to database
  static async migrateLocalFriendships(): Promise<{ migrated: number; errors: number }> {
    const localFriendships = this.getLocalFriendships();
    let migrated = 0;
    let errors = 0;

    for (const friendship of localFriendships) {
      try {
        await this.addFriendship({
          from: friendship.from,
          to: friendship.to,
          label: friendship.label,
          type: friendship.type || 'manual'
        });
        migrated++;
      } catch (error) {
        console.error(`Failed to migrate friendship ${friendship.id}:`, error);
        errors++;
      }
    }

    // Clear localStorage after successful migration
    if (migrated > 0 && typeof window !== 'undefined') {
      localStorage.removeItem('ens-friendships');
    }

    return { migrated, errors };
  }

  // Get database statistics
  static async getStats(): Promise<any> {
    try {
      const response = await fetch(`${this.API_BASE}/profiles/sync`);
      
      if (!response.ok) {
        throw new Error('Failed to fetch stats');
      }

      const data = await response.json();
      return data.stats;
    } catch (error) {
      console.error('Error fetching stats:', error);
      return null;
    }
  }

  // Process profiles and auto-detect social connections
  static async processProfilesAndDetectConnections(profiles: ENSProfileData[]): Promise<{
    syncResult: any;
    socialResult: any;
    allFriendships: Friendship[];
  }> {
    try {
      // First, sync all profiles to database
      const syncResult = await this.syncProfiles(profiles);
      
      // Then detect social connections
      const socialResult = await this.detectSocialConnections(profiles);
      
      // Finally, get all friendships
      const allFriendships = await this.getFriendships();

      return {
        syncResult,
        socialResult,
        allFriendships
      };
    } catch (error) {
      console.error('Error processing profiles:', error);
      throw error;
    }
  }
}

// Export for backward compatibility
export const FriendshipDB = FriendshipDBService;