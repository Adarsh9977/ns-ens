import { prisma } from './db';

// Types for the service
export enum FriendshipType {
  MANUAL = 'MANUAL',
  SOCIAL = 'SOCIAL',
  MIXED = 'MIXED'
}

export enum ActivityAction {
  CREATED = 'CREATED',
  UPDATED = 'UPDATED',
  DELETED = 'DELETED',
  SOCIAL_DETECTED = 'SOCIAL_DETECTED',
  SOCIAL_LOST = 'SOCIAL_LOST'
}

export interface CreateFriendshipInput {
  fromEns: string;
  toEns: string;
  label?: string;
  type?: FriendshipType;
  sharedPlatforms?: string[];
}

export interface ENSProfileInput {
  ensName: string;
  resolvedAddress?: string;
  avatar?: string;
  twitterHandle?: string;
  githubHandle?: string;
  discordHandle?: string;
  telegramHandle?: string;
  textRecords?: any;
}

export class FriendshipService {
  
  /**
   * Create or update an ENS profile
   */
  static async upsertENSProfile(profileData: ENSProfileInput) {
    try {
      // Validate required fields
      if (!profileData.ensName) {
        console.error('Invalid profile data received:', profileData);
        throw new Error(`ensName is required for profile upsert. Received: ${JSON.stringify(profileData)}`);
      }

      // Normalize ENS name to lowercase for consistency
      const normalizedEnsName = profileData.ensName.toLowerCase();
      
      const profile = await prisma.eNSProfile.upsert({
        where: { ensName: normalizedEnsName },
        update: {
          resolvedAddress: profileData.resolvedAddress,
          avatar: profileData.avatar,
          twitterHandle: profileData.twitterHandle,
          githubHandle: profileData.githubHandle,
          discordHandle: profileData.discordHandle,
          telegramHandle: profileData.telegramHandle,
          textRecords: profileData.textRecords,
          lastSynced: new Date(),
        },
        create: {
          ensName: normalizedEnsName,
          resolvedAddress: profileData.resolvedAddress,
          avatar: profileData.avatar,
          twitterHandle: profileData.twitterHandle,
          githubHandle: profileData.githubHandle,
          discordHandle: profileData.discordHandle,
          telegramHandle: profileData.telegramHandle,
          textRecords: profileData.textRecords,
        },
      });
      return profile;
    } catch (error) {
      console.error('Error upserting ENS profile:', error);
      throw new Error('Failed to create or update ENS profile');
    }
  }

  /**
   * Get an ENS profile by name
   */
  static async getENSProfile(ensName: string) {
    try {
      return await prisma.eNSProfile.findUnique({
        where: { ensName: ensName.toLowerCase() },
        include: {
          friendshipsFrom: {
            include: {
              toProfile: true
            }
          },
          friendshipsTo: {
            include: {
              fromProfile: true
            }
          }
        }
      });
    } catch (error) {
      console.error('Error fetching ENS profile:', error);
      throw new Error('Failed to fetch ENS profile');
    }
  }

  /**
   * Create a friendship between two ENS profiles
   */
  static async createFriendship(input: CreateFriendshipInput) {
    try {
      // Normalize ENS names to lowercase for consistency
      const normalizedFromEns = input.fromEns.toLowerCase();
      const normalizedToEns = input.toEns.toLowerCase();
      
      console.log(`Creating friendship: ${normalizedFromEns} -> ${normalizedToEns}`);
      
      // Create or get profiles (create if they don't exist)
      const fromProfile = await prisma.eNSProfile.upsert({
        where: { ensName: normalizedFromEns },
        update: { lastSynced: new Date() },
        create: { ensName: normalizedFromEns }
      });
      
      const toProfile = await prisma.eNSProfile.upsert({
        where: { ensName: normalizedToEns },
        update: { lastSynced: new Date() },
        create: { ensName: normalizedToEns }
      });
      
      console.log(`Profile upsert results: from=${fromProfile.id}, to=${toProfile.id}`);

      // Check if friendship already exists (in either direction)
      const existingFriendship = await prisma.friendship.findFirst({
        where: {
          OR: [
            { fromEnsId: fromProfile.id, toEnsId: toProfile.id },
            { fromEnsId: toProfile.id, toEnsId: fromProfile.id }
          ]
        }
      });

      if (existingFriendship) {
        // Update existing friendship if it's being upgraded from SOCIAL to MIXED
        if (existingFriendship.type === FriendshipType.SOCIAL && input.type === FriendshipType.MANUAL) {
          const updatedFriendship = await prisma.friendship.update({
            where: { id: existingFriendship.id },
            data: {
              type: FriendshipType.MIXED,
              label: input.label || existingFriendship.label,
            },
            include: {
              fromProfile: true,
              toProfile: true
            }
          });

          // Log activity
          await this.logActivity(existingFriendship.id, ActivityAction.UPDATED, {
            action: 'upgraded_to_mixed',
            label: input.label
          });

          return updatedFriendship;
        }
        throw new Error('Friendship already exists between these profiles');
      }

      // Create new friendship
      const friendship = await prisma.friendship.create({
        data: {
          fromEnsId: fromProfile.id,
          toEnsId: toProfile.id,
          label: input.label,
          type: input.type || FriendshipType.MANUAL,
          sharedPlatforms: input.sharedPlatforms || [],
        },
        include: {
          fromProfile: true,
          toProfile: true
        }
      });

      // Log activity
      await this.logActivity(friendship.id, ActivityAction.CREATED, {
        type: input.type,
        label: input.label,
        sharedPlatforms: input.sharedPlatforms
      });

      return friendship;
    } catch (error) {
      console.error('Error creating friendship:', error);
      throw error;
    }
  }

  /**
   * Delete a friendship by ID
   */
  static async deleteFriendship(friendshipId: string) {
    try {
      // Log activity before deletion
      await this.logActivity(friendshipId, ActivityAction.DELETED, {});

      const deletedFriendship = await prisma.friendship.delete({
        where: { id: friendshipId },
        include: {
          fromProfile: true,
          toProfile: true
        }
      });

      return deletedFriendship;
    } catch (error) {
      console.error('Error deleting friendship:', error);
      throw new Error('Failed to delete friendship');
    }
  }

  /**
   * Get all friendships for a specific ENS name
   */
  static async getFriendshipsForENS(ensName: string) {
    try {
      const profile = await prisma.eNSProfile.findUnique({
        where: { ensName: ensName.toLowerCase() },
        include: {
          friendshipsFrom: {
            include: {
              toProfile: true
            }
          },
          friendshipsTo: {
            include: {
              fromProfile: true
            }
          }
        }
      });

      if (!profile) {
        return [];
      }

      // Combine both directions of friendships
      const friendships = [
        ...profile.friendshipsFrom.map((f: any) => ({
          ...f,
          otherProfile: f.toProfile
        })),
        ...profile.friendshipsTo.map((f: any) => ({
          ...f,
          otherProfile: f.fromProfile
        }))
      ];

      return friendships;
    } catch (error) {
      console.error('Error fetching friendships:', error);
      throw new Error('Failed to fetch friendships');
    }
  }

  /**
   * Get all friendships (for network visualization)
   */
  static async getAllFriendships() {
    try {
      return await prisma.friendship.findMany({
        include: {
          fromProfile: true,
          toProfile: true
        },
        orderBy: {
          createdAt: 'desc'
        }
      });
    } catch (error) {
      console.error('Error fetching all friendships:', error);
      throw new Error('Failed to fetch friendships');
    }
  }

  static async detectSocialConnections(profiles: ENSProfileInput[]) {
    try {
      const detectedConnections: CreateFriendshipInput[] = [];

      // Create or update profiles first
      const dbProfiles = await Promise.all(
        profiles.map(profile => this.upsertENSProfile(profile))
      );

      // Compare each profile with every other profile
      for (let i = 0; i < dbProfiles.length; i++) {
        for (let j = i + 1; j < dbProfiles.length; j++) {
          const profile1 = dbProfiles[i];
          const profile2 = dbProfiles[j];
          
          const sharedPlatforms: string[] = [];
          
          // Check shared social platforms
          if (profile1.twitterHandle && profile2.twitterHandle) {
            sharedPlatforms.push('Twitter');
          }
          if (profile1.githubHandle && profile2.githubHandle) {
            sharedPlatforms.push('GitHub');
          }
          if (profile1.discordHandle && profile2.discordHandle) {
            sharedPlatforms.push('Discord');
          }
          if (profile1.telegramHandle && profile2.telegramHandle) {
            sharedPlatforms.push('Telegram');
          }

          if (sharedPlatforms.length > 0) {
            detectedConnections.push({
              fromEns: profile1.ensName,
              toEns: profile2.ensName,
              label: sharedPlatforms.join(', '),
              type: FriendshipType.SOCIAL,
              sharedPlatforms
            });
          }
        }
      }

      // Create social friendships
      const createdFriendships = [];
      for (const connection of detectedConnections) {
        try {
          const friendship = await this.createFriendship(connection);
          createdFriendships.push(friendship);
        } catch (error) {
          // Friendship might already exist, continue with others
          console.log(`Social connection already exists: ${connection.fromEns} <-> ${connection.toEns}`);
        }
      }

      return {
        detected: detectedConnections.length,
        created: createdFriendships.length,
        friendships: createdFriendships
      };
    } catch (error) {
      console.error('Error detecting social connections:', error);
      throw new Error('Failed to detect social connections');
    }
  }

  /**
   * Clear all friendships of a specific type
   */
  static async clearFriendshipsByType(type: FriendshipType) {
    try {
      const deleted = await prisma.friendship.deleteMany({
        where: { type }
      });
      return deleted.count;
    } catch (error) {
      console.error('Error clearing friendships by type:', error);
      throw new Error('Failed to clear friendships');
    }
  }

  /**
   * Log friendship activity
   */
  private static async logActivity(friendshipId: string, action: ActivityAction, details: any) {
    try {
      await prisma.friendshipActivity.create({
        data: {
          friendshipId,
          action,
          details
        }
      });
    } catch (error) {
      console.error('Error logging activity:', error);
      // Don't throw here as this is auxiliary functionality
    }
  }

  /**
   * Get friendship statistics
   */
  static async getFriendshipStats() {
    try {
      const [
        totalFriendships,
        manualFriendships,
        socialFriendships,
        mixedFriendships,
        totalProfiles
      ] = await Promise.all([
        prisma.friendship.count(),
        prisma.friendship.count({ where: { type: FriendshipType.MANUAL } }),
        prisma.friendship.count({ where: { type: FriendshipType.SOCIAL } }),
        prisma.friendship.count({ where: { type: FriendshipType.MIXED } }),
        prisma.eNSProfile.count()
      ]);

      return {
        totalFriendships,
        manualFriendships,
        socialFriendships,
        mixedFriendships,
        totalProfiles
      };
    } catch (error) {
      console.error('Error fetching friendship stats:', error);
      throw new Error('Failed to fetch friendship statistics');
    }
  }
}