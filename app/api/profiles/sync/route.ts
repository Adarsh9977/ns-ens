import { NextRequest, NextResponse } from 'next/server';
import { FriendshipService } from '@/lib/friendship-service';
import { connectToDatabase } from '@/lib/db';

export async function POST(request: NextRequest) {
  try {
    await connectToDatabase();
    const body = await request.json();
    const { profiles } = body;

    if (!profiles || !Array.isArray(profiles)) {
      return NextResponse.json(
        { error: 'Profiles array is required' }, 
        { status: 400 }
      );
    }

    // Process each profile
    const processedProfiles = [];
    for (const profileData of profiles) {
      if (!profileData.ensName) {
        continue; // Skip invalid profiles
      }

      // Extract social handles from the profile data
      const socialHandles = profileData.socialHandles || {};
      
      const processedProfile = await FriendshipService.upsertENSProfile({
        ensName: profileData.name || profileData.ensName,
        resolvedAddress: profileData.resolvedAddress,
        avatar: profileData.avatar,
        twitterHandle: socialHandles.twitter,
        githubHandle: socialHandles.github,
        discordHandle: socialHandles.discord,
        telegramHandle: socialHandles.telegram,
        textRecords: profileData.textRecords || {},
      });

      processedProfiles.push(processedProfile);
    }

    return NextResponse.json({ 
      success: true,
      message: `Synced ${processedProfiles.length} profiles`,
      profiles: processedProfiles.map(p => ({
        id: p.id,
        ensName: p.ensName,
        resolvedAddress: p.resolvedAddress,
        avatar: p.avatar,
        socialHandles: {
          twitter: p.twitterHandle,
          github: p.githubHandle,
          discord: p.discordHandle,
          telegram: p.telegramHandle,
        }
      }))
    });
  } catch (error) {
    console.error('POST /api/profiles/sync error:', error);
    return NextResponse.json(
      { error: 'Failed to sync profiles', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
}

export async function GET(request: NextRequest) {
  try {
    await connectToDatabase();
    const { searchParams } = new URL(request.url);
    const ensName = searchParams.get('ensName');

    if (ensName) {
      // Get specific profile
      const profile = await FriendshipService.getENSProfile(ensName);
      if (!profile) {
        return NextResponse.json(
          { error: 'Profile not found' }, 
          { status: 404 }
        );
      }

      return NextResponse.json({
        success: true,
        profile: {
          id: profile.id,
          ensName: profile.ensName,
          resolvedAddress: profile.resolvedAddress,
          avatar: profile.avatar,
          socialHandles: {
            twitter: profile.twitterHandle,
            github: profile.githubHandle,
            discord: profile.discordHandle,
            telegram: profile.telegramHandle,
          },
          friendships: [
            ...profile.friendshipsFrom.map((f: any) => ({
              id: f.id,
              type: f.type,
              otherProfile: f.toProfile.ensName,
              label: f.label
            })),
            ...profile.friendshipsTo.map((f: any) => ({
              id: f.id,
              type: f.type,
              otherProfile: f.fromProfile.ensName,
              label: f.label
            }))
          ]
        }
      });
    } else {
      // Get all profiles with basic info
      const stats = await FriendshipService.getFriendshipStats();
      return NextResponse.json({
        success: true,
        stats
      });
    }
  } catch (error) {
    console.error('GET /api/profiles/sync error:', error);
    return NextResponse.json(
      { error: 'Failed to fetch profiles', details: error instanceof Error ? error.message : 'Unknown error' }, 
      { status: 500 }
    );
  }
}